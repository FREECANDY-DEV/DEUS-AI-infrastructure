const express = require('express');
const router = express.Router();
const { Ollama } = require('ollama');

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

router.get('/models', async (req, res) => {
    try {
        const response = await ollama.list();
        res.json(Array.isArray(response?.models) ? response.models : []);
    } catch (error) {
        // Ollama often offline — don't 500 the IDE; return empty list
        console.warn('[ollama] /models unavailable:', error.message);
        res.json([]);
    }
});

router.post('/pull', async (req, res) => {
    try {
        const { model } = req.body;
        const response = await ollama.pull({ model });
        res.json({ success: true, response });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/delete', async (req, res) => {
    try {
        const { model } = req.body;
        await ollama.delete({ model });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
