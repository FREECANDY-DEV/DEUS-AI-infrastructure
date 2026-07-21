const fs = require('fs');

function patchBountyScript(filepath) {
    let code = fs.readFileSync(filepath, 'utf8');

    code = code.replace(/openai: deusStorage\.getItem\('deus_api_key_openai'\) \|\| ''/,
`openai: deusStorage.getItem('deus_api_key_openai') || '',
    groq: deusStorage.getItem('deus_api_key_groq') || '',
    deepseek: deusStorage.getItem('deus_api_key_deepseek') || '',
    cursor: deusStorage.getItem('deus_api_key_cursor') || '',
    zai: deusStorage.getItem('deus_api_key_zai') || ''`);

    const newTreeData = `    const treeData = [
        { provider: "google", label: "Google Gemini", models: ["gemini-1.5-pro", "gemini-1.5-flash", "gemini-2.5-flash", "Gemini 3.1 Pro (High)"] },
        { provider: "anthropic", label: "Anthropic", models: ["claude-3-5-sonnet", "claude-3-opus", "claude-3-haiku"] },
        { provider: "openai", label: "OpenAI", models: ["gpt-4o", "gpt-4-turbo", "gpt-3.5-turbo"] },
        { provider: "groq", label: "Groq", models: ["llama3-8b-8192", "mixtral-8x7b-32768"] },
        { provider: "deepseek", label: "DeepSeek", models: ["deepseek-chat", "deepseek-reasoner"] },
        { provider: "cursor", label: "Cursor", models: ["composer-2.5", "composer-2", "default", "grok-4.5"] },
        { provider: "zai", label: "Z.ai (GLM)", models: ["glm-4.6", "glm-4.5", "glm-4-flash"] }
    ];`;

    code = code.replace(/const treeData = \[\s*\{ provider: "google"[\s\S]*?\];/, newTreeData);

    fs.writeFileSync(filepath, code);
}

patchBountyScript('c:/Users/emilt/OneDrive/Desktop/DEUS-AI-infrastructure/landing/bounty/script.js');
console.log('patched bounty script.js');
