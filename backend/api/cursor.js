const express = require('express');
const router = express.Router();
const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

// Proxy to create a new Cursor Agent
router.post('/agents', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        
        // Strip non-ASCII characters from the auth header in case the user pasted something weird
        let cleanAuth = authHeader ? authHeader.replace(/[^\x20-\x7E]/g, '') : '';
        
        const response = await fetch("https://api.cursor.com/v1/agents", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": cleanAuth
            },
            body: JSON.stringify(req.body)
        });
        const data = await response.json();
        res.status(response.status).json(data);
    } catch (err) {
        console.error("Cursor Proxy Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Proxy to create a Run for an existing Agent
router.post('/agents/:agentId/runs', async (req, res) => {
    try {
        const { agentId } = req.params;
        const authHeader = req.headers.authorization;
        let cleanAuth = authHeader ? authHeader.replace(/[^\x20-\x7E]/g, '') : '';
        
        const response = await fetch(`https://api.cursor.com/v1/agents/${agentId}/runs`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": cleanAuth
            },
            body: JSON.stringify(req.body)
        });
        const data = await response.json();
        res.status(response.status).json(data);
    } catch (err) {
        console.error("Cursor Proxy Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Proxy to poll Run status
router.get('/agents/:agentId/runs/:runId', async (req, res) => {
    try {
        const { agentId, runId } = req.params;
        const authHeader = req.headers.authorization;
        let cleanAuth = authHeader ? authHeader.replace(/[^\x20-\x7E]/g, '') : '';
        
        const response = await fetch(`https://api.cursor.com/v1/agents/${agentId}/runs/${runId}`, {
            method: "GET",
            headers: {
                "Authorization": cleanAuth
            }
        });
        const data = await response.json();
        res.status(response.status).json(data);
    } catch (err) {
        console.error("Cursor Proxy Error:", err);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
