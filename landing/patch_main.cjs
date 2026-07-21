const fs = require('fs');

function patchFile(filepath) {
    let code = fs.readFileSync(filepath, 'utf8');

    code = code.replace(/cursor: deusStorage\.getItem\('deus_api_key_cursor'\) \|\| ""/, 
`cursor: deusStorage.getItem('deus_api_key_cursor') || "",
            zai: deusStorage.getItem('deus_api_key_zai') || ""`);

    code = code.replace(/apiKeys\.cursor = deusStorage\.getItem\('deus_api_key_cursor'\) \|\| "";/,
`apiKeys.cursor = deusStorage.getItem('deus_api_key_cursor') || "";
                apiKeys.zai = deusStorage.getItem('deus_api_key_zai') || "";`);

    code = code.replace(/\{ id: 'cursor', name: 'Cursor'.*?\}/,
`{ id: 'cursor', name: 'Cursor', models: ['composer-2.5', 'composer-2', 'default', 'grok-4.5'] },
            { id: 'zai', name: 'Z.ai (GLM)', models: ['glm-4.6', 'glm-4.5', 'glm-4-flash'] }`);

    code = code.replace(/const DYNAMIC_MODEL_PROVIDERS = \['anthropic', 'openai', 'groq', 'gemini', 'cursor'\];/,
`const DYNAMIC_MODEL_PROVIDERS = ['anthropic', 'openai', 'groq', 'gemini', 'cursor', 'zai'];`);

    code = code.replace(/groq: aiProvider === 'groq'/,
`groq: aiProvider === 'groq',
            zai: aiProvider === 'zai'`);

    code = code.replace(/deepseek: apiKeys\.deepseek \|\| ''/,
`deepseek: apiKeys.deepseek || '',
                        zai: apiKeys.zai || ''`);

    const zaiChatLogic = `
                } else if (aiProvider === 'zai') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide a Z.ai API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }
                    
                    const zaiMessages = [ { role: "system", content: AI_SYSTEM } ];
                    currentChatMessages.slice(0, -1).forEach(m => {
                        zaiMessages.push({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text });
                    });
                    let contentParts = [{ type: "text", text: fullPromptText }];
                    attachments.forEach(file => {
                        if (file.isImage) {
                            contentParts.push({ type: "image_url", image_url: { url: file.content } });
                        }
                    });
                    zaiMessages.push({ role: "user", content: attachments.length > 0 ? contentParts : fullPromptText });

                    const response = await fetch("https://api.z.ai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": \`Bearer \${userApiKey}\`
                        },
                        body: JSON.stringify({
                            model: aiModel || "glm-4-flash",
                            messages: zaiMessages,
                            temperature: 0.7
                        })
                    });
                    const data = await response.json();
                    if (!response.ok) {
                        answer = \`Z.ai API Error: \${data.error?.message || response.statusText}\`;
                    } else {
                        answer = data.choices?.[0]?.message?.content || "No response from Z.ai.";
                        const usage = data.usage || {};
                        recordProviderUsage('zai', userApiKey, {
                            model: aiModel,
                            inputTokens: usage.prompt_tokens || 0,
                            outputTokens: usage.completion_tokens || 0,
                            totalTokens: usage.total_tokens || 0
                        });
                    }`;

    if (!code.includes("aiProvider === 'zai'")) {
        code = code.replace(/} else if \(aiProvider === 'deepseek'\) \{/, zaiChatLogic + '\n                } else if (aiProvider === \'deepseek\') {');
    }

    fs.writeFileSync(filepath, code);
}

patchFile('c:/Users/emilt/OneDrive/Desktop/DEUS-AI-infrastructure/landing/main.js');
console.log('patched main.js');
