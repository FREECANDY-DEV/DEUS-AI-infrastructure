const { OpenAI } = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const { GoogleGenAI } = require('@google/genai');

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

const callAI = async (provider, model, apiKeys, systemPrompt, messages, tools, onChunk) => {
    if (provider === 'openai') {
        return await openaiAdapter(model, apiKeys.openai, undefined, systemPrompt, messages, tools, onChunk);
    } else if (provider === 'deepseek') {
        return await openaiAdapter(model, apiKeys.deepseek, 'https://api.deepseek.com/v1', systemPrompt, messages, tools, onChunk);
    } else if (provider === 'anthropic') {
        return await anthropicAdapter(model, apiKeys.anthropic, systemPrompt, messages, tools, onChunk);
    } else if (provider === 'gemini') {
        return await geminiAdapter(model, apiKeys.gemini, systemPrompt, messages, tools, onChunk);
    } else {
        throw new Error("Unsupported provider: " + provider);
    }
};

module.exports = { callAI };
