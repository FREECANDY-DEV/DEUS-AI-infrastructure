const path = require('path');
const { OpenAI } = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const { GoogleGenAI } = require('@google/genai');

// Durable Cursor SDK agents for Pro IDE multi-turn chats (keyed by chatId).
const cursorAgents = new Map();
/** Active Cursor runs that can be cancelled via Stop (keyed by chatId). */
const cursorActiveRuns = new Map();

function isChatCancelled(chatKey) {
    return !!(global.deusCancelledChats && global.deusCancelledChats.has(String(chatKey || '')));
}

function clearChatCancelled(chatKey) {
    if (global.deusCancelledChats) global.deusCancelledChats.delete(String(chatKey || ''));
}

async function cancelCursorRun(chatKey) {
    const key = String(chatKey || 'default');
    const run = cursorActiveRuns.get(key);
    if (!run) return { ok: false, reason: 'no_active_run' };
    try {
        if (typeof run.cancel === 'function') {
            await run.cancel();
        }
    } catch (_) { /* ignore */ }
    cursorActiveRuns.delete(key);
    return { ok: true };
}

const loadCursorSdk = async () => import('@cursor/sdk');

/** Detect whether the user's latest message explicitly asks to run/execute something. */
const userAskedToRun = (messages) => {
    const lastUser = [...(messages || [])].reverse().find((m) => m && m.role === 'user');
    const text = String(lastUser?.content || '').toLowerCase();
    if (!text) return false;
    // English + Hebrew run/execute/launch/test/install/build intent
    return /\b(run|execute|launch|start|serve|test|install|build|compile|deploy|npm start|npm run|pip install)\b/i.test(text)
        || /(תריץ|להריץ|הרץ|תרוץ|תפעיל|להפעיל|הפעל|תתקין|להתקין|התקן|תבדוק|לבדוק|בדוק את|תשיק|תעלה שרת|הרם שרת|תבנה ותריץ)/.test(text);
};

/** Short, sharp execution policy placed LAST so composer weights it above the big system blob. */
const buildExecutionPolicy = (wantsRun) => {
    if (wantsRun) {
        return 'EXECUTION POLICY: The user asked you to run something. You may use the shell/terminal, '
            + 'but do ONLY what was requested — do not add extra commands or unrelated steps.';
    }
    return 'EXECUTION POLICY (STRICT): Do NOT run, execute, test, compile, launch, or start anything. '
        + 'Do NOT use the shell/terminal tool at all. ONLY create or edit the exact files the user asked for, then stop. '
        + 'Creating a file is NOT permission to run it. If you think something should be run, do not run it — just say the user can ask you to run it.';
};

const flattenMessagesForCursor = (systemPrompt, messages, executionPolicy = '') => {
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
    // Placed right before the assistant turn = most recent, highest-weight instruction.
    if (executionPolicy) parts.push(`System (highest priority):\n${executionPolicy}`);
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
    const wantsRun = userAskedToRun(messages);
    const executionPolicy = buildExecutionPolicy(wantsRun);
    const prompt = flattenMessagesForCursor(systemPrompt, messages, executionPolicy);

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

    // Stop flags are cleared when a new /api/chat request starts (not here),
    // so a Stop pressed while the request is starting still wins.
    if (isChatCancelled(chatKey)) {
        return {
            role: 'assistant',
            content: 'Stopped by user.',
            cursorAgentId: agent.agentId || agent.id || null,
            stoppedByUser: true,
        };
    }

    let run;
    // Placeholder so Stop during agent.send() can still mark cancel
    cursorActiveRuns.set(chatKey, {
        cancel: async () => {},
        status: 'starting',
    });
    
    let attempts = 0;
    while (attempts < 3) {
        attempts++;
        try {
            run = await agent.send(prompt, { mode: 'agent' });
            break;
        } catch (sendErr) {
            const errStr = String(sendErr?.message || sendErr || '').toLowerCase();
            if (isMissing(sendErr)) {
                cursorAgents.delete(chatKey);
                agent = await createAgent();
                if (attempts < 3) continue;
                cursorActiveRuns.delete(chatKey);
                throw sendErr;
            } else if (errStr.includes('quota') || errStr.includes('usage limit') || errStr.includes('resource_exhausted')) {
                cursorActiveRuns.delete(chatKey);
                throw sendErr;
            } else if (errStr.includes('429') || errStr.includes('too many') || errStr.includes('rate limit')) {
                if (attempts < 3) {
                    console.log(`[cursor] Rate limit hit. Retrying in ${attempts * 5}s...`);
                    await new Promise(resolve => setTimeout(resolve, attempts * 5000));
                    continue;
                }
                cursorActiveRuns.delete(chatKey);
                throw sendErr;
            } else {
                cursorActiveRuns.delete(chatKey);
                throw sendErr;
            }
        }
    }

    if (isChatCancelled(chatKey)) {
        try { if (run && typeof run.cancel === 'function') await run.cancel(); } catch (_) {}
        cursorActiveRuns.delete(chatKey);
        return {
            role: 'assistant',
            content: 'Stopped by user.',
            cursorAgentId: agent.agentId || agent.id || null,
            stoppedByUser: true,
        };
    }

    cursorActiveRuns.set(chatKey, run);

    const { handleCursorStreamEvent, stopTrackedTool, isShellToolName, extractCommand } = require('../utils/cursor-shell-tracker');
    const {
        handleCursorWriteEvent,
        isWriteToolName,
        getEventToolName,
        approvePendingWrite,
    } = require('../utils/pending-writes');
    const {
        createWorkspaceSnapshot,
        stageWorkspaceDiffs,
    } = require('../utils/workspace-file-gate');

    const allowShellAuto = !!context.autoApprove;

    // Cursor's composer sometimes merges two ids for one tool call (call_id + fc_ id)
    // and serializes them joined by a newline. Keep only the first, canonical segment
    // so ids stay URL-safe and match consistently between display and staging.
    const canonId = (x) => String(x ?? '').split('\n')[0].trim();
    /** Shell/install tools blocked until the user approves in DEUS (Cursor otherwise runs them immediately). */
    const pendingShellTools = [];
    let pausedForApproval = false;

    let content = '';
    let cancelled = false;
    let workspaceSnapshot = null;
    try {
        workspaceSnapshot = await createWorkspaceSnapshot(cwd);
    } catch (e) {
        console.warn('[cursor] workspace snapshot failed:', e?.message || e);
    }

    const scanWorkspace = async (reason) => {
        if (!workspaceSnapshot || context.autoApproveFiles) {
            if (workspaceSnapshot && context.autoApproveFiles) {
                try {
                    await stageWorkspaceDiffs(workspaceSnapshot, {
                        chatId: chatKey,
                        autoApproveFiles: true,
                    });
                } catch (e) {
                    console.warn('[cursor] workspace auto-approve scan failed:', reason, e?.message || e);
                }
            }
            return;
        }
        try {
            const staged = await stageWorkspaceDiffs(workspaceSnapshot, {
                chatId: chatKey,
                autoApproveFiles: false,
            });
            if (staged?.length) {
                console.log(`[cursor] staged ${staged.length} file change(s) for approval (${reason})`);
            }
        } catch (e) {
            console.warn('[cursor] workspace scan failed:', reason, e?.message || e);
        }
    };

    // Always consume the stream when available so shell/write tool_calls are tracked.
    try {
        if (typeof run.stream === 'function') {
            try {
                for await (const event of run.stream()) {
                    if (isChatCancelled(chatKey)) {
                        cancelled = true;
                        try { await run.cancel(); } catch (_) {}
                        break;
                    }
                    try {
                        handleCursorStreamEvent(event, { chatId: chatKey, cwd });
                    } catch (_) { /* ignore tracker errors */ }

                    try {
                        const toolName = getEventToolName(event) || event?.name;
                        const st = String(event?.status || '').toLowerCase();
                        const callId = canonId(event?.call_id || event?.callId || event?.id);

                        // Gate shell: Cursor runs commands immediately — stop & queue for DEUS approval
                        if (!allowShellAuto && event?.type === 'tool_call' && isShellToolName(toolName)) {
                            const args = event.args || getEventArgsSafe(event) || {};
                            const cmd = extractCommand(args) || '';
                            const shellTool = {
                                id: callId || `shell-${Date.now().toString(36)}`,
                                function: {
                                    name: 'run_terminal_command',
                                    arguments: typeof args === 'string'
                                        ? args
                                        : JSON.stringify({
                                            ...(typeof args === 'object' ? args : {}),
                                            command: cmd || (typeof args === 'object' ? args.command : '') || '',
                                        }),
                                },
                                status: 'pending',
                            };
                            if (!pendingShellTools.some((t) => String(t.id) === String(shellTool.id))) {
                                pendingShellTools.push(shellTool);
                            }
                            try { stopTrackedTool(shellTool.id); } catch (_) {}
                            if (onChunk) onChunk(null, shellTool);
                            if (st === 'running' || st === 'in_progress' || st === '' || st === 'completed') {
                                pausedForApproval = true;
                                cancelled = true;
                                try { await run.cancel(); } catch (_) {}
                                console.log('[cursor] paused shell for user approval:', (cmd || '').slice(0, 120));
                                break;
                            }
                        }

                        if (event?.type === 'tool_call' && isWriteToolName(toolName)) {
                            // Capture Cursor writes into pending approval (revert disk until user approves)
                            // eslint-disable-next-line no-await-in-loop
                            const staged = await handleCursorWriteEvent(event, { chatId: chatKey, cwd });
                            if (context.autoApproveFiles) {
                                if (staged?.phase === 'staged' && staged.pending?.id) {
                                    // eslint-disable-next-line no-await-in-loop
                                    await approvePendingWrite(staged.pending.id);
                                }
                            } else if (staged && (staged.phase === 'staged' || staged.phase === 'already-pending')) {
                                // A file edit is now waiting for the user to approve. STOP the Cursor
                                // run here (same as we do for shell) and hand control back. Otherwise
                                // Cursor keeps streaming and calling the API while the UI shows the
                                // approve button — which floods the provider and surfaces as a bogus
                                // "rate/usage limit". The run resumes only after the user approves.
                                pausedForApproval = true;
                                cancelled = true;
                                try { await run.cancel(); } catch (_) {}
                                console.log('[cursor] paused write for user approval:', toolName, staged.pending?.id || '');
                                break;
                            }
                        }
                        // After any completed tool, scan disk — catches write/edit/shell redirects
                        if (event?.type === 'tool_call' && (st === 'completed' || st === 'error')) {
                            // eslint-disable-next-line no-await-in-loop
                            await scanWorkspace(`tool:${toolName || 'unknown'}`);
                        }
                    } catch (writeErr) {
                        console.warn('[cursor] write staging error:', writeErr?.message || writeErr);
                    }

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
                            const toolName = getEventToolName(event) || event.name || 'shell';
                            if (!allowShellAuto && isShellToolName(toolName)) {
                                // already emitted as pending run_terminal_command above
                            } else {
                                onChunk(null, {
                                    id: canonId(event.call_id || event.callId || event.id),
                                    function: {
                                        name: toolName,
                                        arguments: typeof event.args === 'string'
                                            ? event.args
                                            : JSON.stringify(event.args || getEventArgsSafe(event) || {}),
                                    },
                                    status: event.status,
                                });
                            }
                        } catch (_) {}
                    }
                }
            } catch (streamErr) {
                console.warn('[cursor] stream error:', streamErr?.message || streamErr);
                const errStr = String(streamErr?.message || streamErr || '').toLowerCase();
                if (errStr.includes('quota') || errStr.includes('usage limit') || errStr.includes('resource_exhausted') || errStr.includes('429') || errStr.includes('rate limit') || errStr.includes('too many')) {
                    streamErr.partialText = content;
                    throw streamErr;
                }
                // Fall through to wait() if streaming shape differs but it's not a hard quota/rate limit error.
            }
        }

        // Final sweep — any leftover writes after stream ends
        await scanWorkspace('end');

        if (pausedForApproval) {
            try { await run.cancel(); } catch (_) {}
            await scanWorkspace('paused');
            return {
                role: 'assistant',
                content: content || 'Waiting for your approval before running commands.',
                cursorAgentId: agent.agentId || agent.id || null,
                tool_calls: pendingShellTools,
                pausedForApproval: true,
            };
        }

        if (cancelled || isChatCancelled(chatKey)) {
            try { await run.cancel(); } catch (_) {}
            return {
                role: 'assistant',
                content: content || 'Stopped by user.',
                cursorAgentId: agent.agentId || agent.id || null,
                stoppedByUser: true,
                tool_calls: pendingShellTools.length ? pendingShellTools : undefined,
            };
        }

        const result = await run.wait();
        await scanWorkspace('wait');
        if (isChatCancelled(chatKey) || result?.status === 'cancelled') {
            return {
                role: 'assistant',
                content: content || 'Stopped by user.',
                cursorAgentId: agent.agentId || agent.id || null,
                stoppedByUser: true,
                tool_calls: pendingShellTools.length ? pendingShellTools : undefined,
            };
        }

        const finalText = extractCursorText(result) || content || '';
        if (onChunk && finalText && !content) {
            // No streamed tokens — emit the full answer once so the UI still updates.
            onChunk(finalText);
        }

        if (result?.status === 'error' || result?.status === 'ERROR') {
            const err = new Error(result?.error?.message || finalText || 'Cursor run failed');
            err.partialText = content;
            throw err;
        }

        return {
            role: 'assistant',
            content: finalText || 'The Cursor agent finished but returned no text.',
            cursorAgentId: agent.agentId || agent.id || null,
            tool_calls: pendingShellTools.length ? pendingShellTools : undefined,
        };
    } finally {
        if (cursorActiveRuns.get(chatKey) === run) cursorActiveRuns.delete(chatKey);
        // Close leftover agent shells after the turn (not while paused waiting for Approve)
        if (!pausedForApproval) {
            try {
                const { cleanupFinishedAgentProcesses } = require('../utils/cursor-shell-tracker');
                cleanupFinishedAgentProcesses(chatKey);
            } catch (_) {}
        }
    }
};

function getEventArgsSafe(event) {
    try {
        const { getEventToolName: _n } = require('../utils/pending-writes');
        if (event?.args != null) return event.args;
        if (event?.tool_call && typeof event.tool_call === 'object') {
            const keys = Object.keys(event.tool_call);
            const first = keys[0] ? event.tool_call[keys[0]] : null;
            return first?.args || first || {};
        }
    } catch (_) {}
    return {};
}

const openaiAdapter = async (model, apiKey, baseURL, systemPrompt, messages, tools, onChunk) => {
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
    } else if (provider === 'zai') {
        // Z.AI (Zhipu GLM) — OpenAI-compatible endpoint. Primary: open.bigmodel.cn, fallback: api.z.ai
        const zaiBase = process.env.ZAI_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4';
        const zaiModel = model || 'glm-4.5-flash';
        return await openaiAdapter(zaiModel, keys.zai, zaiBase, systemPrompt, messages, tools, onChunk);
    } else {
        throw new Error("Unsupported provider: " + provider);
    }
};

module.exports = { callAI, cancelCursorRun, clearChatCancelled, isChatCancelled };
