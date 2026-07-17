const path = require('path');
const { OpenAI } = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const { GoogleGenAI } = require('@google/genai');

// Durable Cursor SDK agents for Pro IDE multi-turn chats (keyed by chatId).
const cursorAgents = new Map();

const loadCursorSdk = async () => import('@cursor/sdk');

const flattenMessagesForCursor = (systemPrompt, messages) => {
    const parts = [];
    if (systemPrompt) parts.push(`System:\n${systemPrompt}`);
    for (const m of messages || []) {
        if (!m) continue;
        if (m.role === 'system') {
            parts.push(`System:\n${m.content || ''}`);
            continue;
        }
        if (m.role === 'tool') {
            parts.push(`Tool result (${m.name || m.tool_call_id || 'tool'}):\n${m.content || ''}`);
            continue;
        }
        if (m.role === 'assistant') {
            let block = `Assistant:\n${m.content || ''}`;
            if (m.tool_calls?.length) {
                block += `\n[tool_calls: ${JSON.stringify(m.tool_calls)}]`;
            }
            parts.push(block);
            continue;
        }
        parts.push(`User:\n${m.content || ''}`);
    }
    parts.push('Assistant:');
    return parts.join('\n\n');
};

const extractCursorText = (result) => {
    if (!result) return '';
    if (typeof result.result === 'string' && result.result.trim()) return result.result.trim();
    if (typeof result.text === 'string' && result.text.trim()) return result.text.trim();
    return '';
};

/**
 * Cursor adapter for Pro IDE: uses the same @cursor/sdk local runtime as the landing chat.
 * Cursor agents already have their own file/terminal tools against `cwd`, so we do not
 * map DEUS tool_calls here — the agent acts directly in the workspace.
 */
const cursorAdapter = async (model, apiKey, systemPrompt, messages, tools, onChunk, context = {}) => {
    if (!apiKey) throw new Error('Cursor API key required. Open Settings and paste your crsr_ / key_ API key.');

    const { Agent } = await loadCursorSdk();
    const cwd = context.cwd || path.resolve(__dirname, '../../data/projects/default/code');
    const chatKey = context.chatId || 'default';
    const modelId = (!model || model === 'default') ? 'composer-2.5' : String(model);
    const prompt = flattenMessagesForCursor(systemPrompt, messages);

    const isMissing = (err) => /not found|AgentNotFound|unknown agent/i.test(err?.message || String(err || ''));

    let entry = cursorAgents.get(chatKey);
    let agent = entry?.agent || null;

    const createAgent = async () => {
        const a = await Agent.create({
            apiKey,
            model: { id: modelId },
            local: { cwd },
            name: `DEUS Pro ${chatKey}`.slice(0, 100)
        });
        cursorAgents.set(chatKey, { agent: a, agentId: a.agentId || a.id });
        return a;
    };

    if (!agent && entry?.agentId) {
        try {
            agent = await Agent.resume(entry.agentId, { apiKey });
            cursorAgents.set(chatKey, { agent, agentId: entry.agentId });
        } catch (e) {
            if (!isMissing(e)) throw e;
            agent = null;
        }
    }

    if (!agent && context.agentId) {
        try {
            agent = await Agent.resume(context.agentId, { apiKey });
            cursorAgents.set(chatKey, { agent, agentId: context.agentId });
        } catch (e) {
            if (!isMissing(e)) throw e;
            agent = null;
        }
    }

    if (!agent) agent = await createAgent();

    let run;
    try {
        run = await agent.send(prompt);
    } catch (sendErr) {
        if (!isMissing(sendErr)) throw sendErr;
        cursorAgents.delete(chatKey);
        agent = await createAgent();
        run = await agent.send(prompt);
    }

    const { handleCursorStreamEvent } = require('../utils/cursor-shell-tracker');
    const { handleCursorWriteEvent, isWriteToolName } = require('../utils/pending-writes');

    let content = '';
    // Always consume the stream when available so shell/write tool_calls are tracked.
    if (typeof run.stream === 'function') {
        try {
            for await (const event of run.stream()) {
                try {
                    handleCursorStreamEvent(event, { chatId: chatKey, cwd });
                } catch (_) { /* ignore tracker errors */ }

                try {
                    if (event?.type === 'tool_call' && isWriteToolName(event.name)) {
                        // Capture Cursor writes into pending approval (revert disk until user approves)
                        // eslint-disable-next-line no-await-in-loop
                        await handleCursorWriteEvent(event, { chatId: chatKey, cwd });
                    }
                } catch (_) { /* ignore write staging errors */ }

                if (event?.type === 'assistant' && event.message?.content) {
                    for (const block of event.message.content) {
                        if (block?.type === 'text' && block.text) {
                            content += block.text;
                            if (onChunk) onChunk(block.text);
                        }
                    }
                } else if (event?.type === 'text' && event.text) {
                    content += event.text;
                    if (onChunk) onChunk(event.text);
                } else if (event?.type === 'tool_call' && onChunk) {
                    try {
                        onChunk(null, {
                            id: event.call_id || event.callId,
                            function: {
                                name: event.name || 'shell',
                                arguments: typeof event.args === 'string'
                                    ? event.args
                                    : JSON.stringify(event.args || {}),
                            },
                            status: event.status,
                        });
                    } catch (_) {}
                }
            }
        } catch (_) {
            // Fall through to wait() if streaming shape differs.
        }
    }

    const result = await run.wait();
    const finalText = extractCursorText(result) || content || '';
    if (onChunk && finalText && !content) {
        // No streamed tokens — emit the full answer once so the UI still updates.
        onChunk(finalText);
    }

    if (result?.status === 'error' || result?.status === 'ERROR') {
        throw new Error(result?.error?.message || finalText || 'Cursor run failed');
    }

    return {
        role: 'assistant',
        content: finalText || 'The Cursor agent finished but returned no text.',
        cursorAgentId: agent.agentId || agent.id || null
    };
};

const openaiAdapter = async (model, apiKey, baseURL, systemPrompt, messages, tools) => {
    const client = new OpenAI({ apiKey, baseURL });
    const formattedMsgs = [{ role: 'system', content: systemPrompt }, ...messages.map(m => {
        const msg = { role: m.role, content: m.content || '' };
        if (m.tool_calls) msg.tool_calls = m.tool_calls;
        if (m.tool_call_id) msg.tool_call_id = m.tool_call_id;
        if (m.role === 'tool' && !m.tool_call_id) msg.tool_call_id = m.name; // fallback
        return msg;
    })];
    
    const options = { model, messages: formattedMsgs };
    if (tools && tools.length > 0) options.tools = tools;
    
    if (onChunk) {
        options.stream = true;
        const stream = await client.chat.completions.create(options);
        let result = { role: 'assistant', content: '', tool_calls: [] };
        for await (const chunk of stream) {
            const delta = chunk.choices[0]?.delta;
            if (delta?.content) {
                result.content += delta.content;
                onChunk(delta.content);
            }
            if (delta?.tool_calls) {
                delta.tool_calls.forEach(tc => {
                    const idx = tc.index;
                    if (!result.tool_calls[idx]) {
                        result.tool_calls[idx] = { id: tc.id || tc.function?.name, function: { name: tc.function?.name || '', arguments: '' } };
                    }
                    if (tc.function?.arguments) {
                        result.tool_calls[idx].function.arguments += tc.function.arguments;
                        onChunk(null, result.tool_calls[idx]);
                    }
                });
            }
        }
        if (result.tool_calls.length === 0) delete result.tool_calls;
        return result;
    }

    const res = await client.chat.completions.create(options);
    const msg = res.choices[0].message;
    
    let result = { role: 'assistant', content: msg.content || '' };
    if (msg.tool_calls) {
        result.tool_calls = msg.tool_calls.map(tc => ({
            id: tc.id || tc.function.name,
            function: {
                name: tc.function.name,
                arguments: typeof tc.function.arguments === 'string' ? tc.function.arguments : JSON.stringify(tc.function.arguments)
            }
        }));
    }
    return result;
};

const anthropicAdapter = async (model, apiKey, systemPrompt, messages, tools, onChunk) => {
    const client = new Anthropic({ apiKey });
    
    const formattedMsgs = messages.map(m => {
        if (m.role === 'user') return { role: 'user', content: m.content };
        if (m.role === 'assistant') {
            const content = [];
            if (m.content) content.push({ type: 'text', text: m.content });
            if (m.tool_calls) {
                m.tool_calls.forEach(tc => {
                    let args = tc.function.arguments;
                    try { if (typeof args === 'string') args = JSON.parse(args); } catch(e){}
                    content.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input: args });
                });
            }
            return { role: 'assistant', content };
        }
        if (m.role === 'tool') {
            return {
                role: 'user',
                content: [{ type: 'tool_result', tool_use_id: m.tool_call_id || m.name, content: m.content }]
            };
        }
        return { role: 'user', content: m.content || '' };
    });
    
    const options = { model, system: systemPrompt, messages: formattedMsgs, max_tokens: 4000 };
    if (tools && tools.length > 0) {
        options.tools = tools.map(t => ({
            name: t.function.name,
            description: t.function.description,
            input_schema: t.function.parameters
        }));
    }
    
    if (onChunk) {
        options.stream = true;
        const stream = await client.messages.create(options);
        let result = { role: 'assistant', content: '', tool_calls: [] };
        let currentToolCall = null;
        
        for await (const event of stream) {
            if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
                result.content += event.delta.text;
                onChunk(event.delta.text);
            } else if (event.type === 'content_block_start' && event.content_block.type === 'tool_use') {
                currentToolCall = {
                    id: event.content_block.id,
                    function: { name: event.content_block.name, arguments: '' }
                };
                result.tool_calls.push(currentToolCall);
            } else if (event.type === 'content_block_delta' && event.delta.type === 'input_json_delta') {
                if (currentToolCall) {
                    currentToolCall.function.arguments += event.delta.partial_json;
                    onChunk(null, currentToolCall);
                }
            }
        }
        if (result.tool_calls.length === 0) delete result.tool_calls;
        return result;
    }

    const res = await client.messages.create(options);
    
    let result = { role: 'assistant', content: '' };
    const tool_calls = [];
    res.content.forEach(block => {
        if (block.type === 'text') result.content += block.text;
        if (block.type === 'tool_use') {
            tool_calls.push({
                id: block.id,
                function: { name: block.name, arguments: JSON.stringify(block.input) }
            });
        }
    });
    if (tool_calls.length > 0) result.tool_calls = tool_calls;
    
    return result;
};

const geminiAdapter = async (model, apiKey, systemPrompt, messages, tools, onChunk) => {
    // Basic fallback using openai format for simplicity, if needed, or implement native.
    // Google GenAI API allows using their SDK. We'll use the OpenAI adapter for gemini if possible, 
    // but Gemini natively uses a different structure. 
    // To save time and ensure stability, we'll try native genai here.
    const ai = new GoogleGenAI({ apiKey });
    
    const formattedMsgs = messages.map(m => {
        if (m.role === 'user') return { role: 'user', parts: [{text: m.content}] };
        if (m.role === 'assistant') {
            const parts = [];
            if (m.content) parts.push({text: m.content});
            if (m.tool_calls) {
                 m.tool_calls.forEach(tc => {
                     let args = tc.function.arguments;
                     try { if (typeof args === 'string') args = JSON.parse(args); } catch(e){}
                     parts.push({ functionCall: { name: tc.function.name, args } });
                 });
            }
            return { role: 'model', parts };
        }
        if (m.role === 'tool') {
            return { role: 'user', parts: [{ functionResponse: { name: m.name, response: { result: m.content } } }] };
        }
        return { role: 'user', parts: [{text: m.content || ''}] };
    });
    
    const options = { model, contents: formattedMsgs, systemInstruction: systemPrompt };
    if (tools && tools.length > 0) {
        options.tools = [{
            functionDeclarations: tools.map(t => ({
                name: t.function.name,
                description: t.function.description,
                parameters: t.function.parameters
            }))
        }];
    }
    
    if (onChunk) {
        const stream = await ai.models.generateContentStream(options);
        let result = { role: 'assistant', content: '', tool_calls: [] };
        for await (const chunk of stream) {
            if (chunk.text) {
                result.content += chunk.text;
                onChunk(chunk.text);
            }
            if (chunk.functionCalls) {
                chunk.functionCalls.forEach(fc => {
                    const tc = {
                        id: fc.name,
                        function: { name: fc.name, arguments: typeof fc.args === 'string' ? fc.args : JSON.stringify(fc.args) }
                    };
                    result.tool_calls.push(tc);
                    onChunk(null, tc);
                });
            }
        }
        if (result.tool_calls.length === 0) delete result.tool_calls;
        return result;
    }

    const res = await ai.models.generateContent(options);
    
    let result = { role: 'assistant', content: '' };
    const tool_calls = [];
    if (res.candidates && res.candidates[0] && res.candidates[0].content) {
        res.candidates[0].content.parts.forEach(part => {
            if (part.text) result.content += part.text;
            if (part.functionCall) {
                tool_calls.push({
                    id: part.functionCall.name,
                    function: { name: part.functionCall.name, arguments: JSON.stringify(part.functionCall.args) }
                });
            }
        });
    }
    if (tool_calls.length > 0) result.tool_calls = tool_calls;
    return result;
};

const callAI = async (provider, model, apiKeys, systemPrompt, messages, tools, onChunk, context = {}) => {
    const keys = apiKeys || {};
    if (provider === 'openai') {
        return await openaiAdapter(model, keys.openai, undefined, systemPrompt, messages, tools, onChunk);
    } else if (provider === 'deepseek') {
        return await openaiAdapter(model, keys.deepseek, 'https://api.deepseek.com/v1', systemPrompt, messages, tools, onChunk);
    } else if (provider === 'anthropic') {
        return await anthropicAdapter(model, keys.anthropic, systemPrompt, messages, tools, onChunk);
    } else if (provider === 'gemini') {
        return await geminiAdapter(model, keys.gemini, systemPrompt, messages, tools, onChunk);
    } else if (provider === 'cursor') {
        return await cursorAdapter(model, keys.cursor, systemPrompt, messages, tools, onChunk, context);
    } else if (provider === 'groq') {
        return await openaiAdapter(model, keys.groq, 'https://api.groq.com/openai/v1', systemPrompt, messages, tools, onChunk);
    } else {
        throw new Error("Unsupported provider: " + provider);
    }
};

module.exports = { callAI };
