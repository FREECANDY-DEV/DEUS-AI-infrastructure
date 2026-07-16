const express = require('express');
const router = express.Router();
const { Ollama } = require('ollama');

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

router.get('/models', async (req, res) => {
    try {
        const response = await ollama.list();
        res.json(response.models);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/pull', async (req, res) => {
    try {
        const { model } = req.body;
        // In a real app we might stream this, but for simplicity we'll just wait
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
