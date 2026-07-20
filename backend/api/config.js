const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

const dataDir = path.join(__dirname, '../data');
const getConfigFile = () => path.join(dataDir, 'config.json');

const init = async () => {
    try { await fs.mkdir(dataDir, { recursive: true }); } catch(e){}
};
init();

const getConfigData = async () => {
    try {
        const data = await fs.readFile(getConfigFile(), 'utf8');
        const parsed = JSON.parse(data);
        return {
            ollamaUrl: parsed.ollamaUrl || 'http://localhost:11434',
            defaultModel: parsed.defaultModel || 'llama3',
            provider: parsed.provider || 'ollama',
            apiKeys: parsed.apiKeys || { openai: '', anthropic: '', gemini: '', deepseek: '', cursor: '', groq: '', zai: '' },
            roles: parsed.roles || []
        };
    } catch(e) {
        return { 
            ollamaUrl: 'http://localhost:11434', 
            defaultModel: 'llama3', 
            provider: 'ollama',
            apiKeys: { openai: '', anthropic: '', gemini: '', deepseek: '', cursor: '', groq: '', zai: '' },
            roles: []
        };
    }
};

router.get('/', async (req, res) => {
    const data = await getConfigData();
    res.json(data);
});

router.post('/', async (req, res) => {
    const { ollamaUrl, defaultModel, provider, apiKeys, roles } = req.body;
    const data = await getConfigData();
    
    if (ollamaUrl !== undefined) data.ollamaUrl = ollamaUrl;
    if (defaultModel !== undefined) data.defaultModel = defaultModel;
    if (provider !== undefined) data.provider = provider;
    if (apiKeys !== undefined) data.apiKeys = { ...data.apiKeys, ...apiKeys };
    if (roles !== undefined) data.roles = roles;
    
    await fs.writeFile(getConfigFile(), JSON.stringify(data, null, 2));
    res.json({ success: true, config: data });
});

module.exports = router;
