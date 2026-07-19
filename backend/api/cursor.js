const express = require('express');
const path = require('path');
const router = express.Router();
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
const { getWorkspaceRoot } = require('../utils');
const { recordUsage } = require('../utils/usage-store');

// Keep durable local agents alive across turns for multi-message chats.
const localAgents = new Map(); // agentId -> Agent

const cleanKey = (raw) => String(raw || '').replace(/[^\x20-\x7E]/g, '').trim();

const extractApiKey = (req) => {
    const auth = req.headers.authorization || '';
    if (/^Bearer\s+/i.test(auth)) return cleanKey(auth.replace(/^Bearer\s+/i, ''));
    if (/^Basic\s+/i.test(auth)) {
        try {
            const decoded = Buffer.from(auth.replace(/^Basic\s+/i, ''), 'base64').toString('utf8');
            return cleanKey(decoded.split(':')[0] || '');
        } catch (_) {
            return '';
        }
    }
    return cleanKey(req.body?.apiKey || req.headers['x-api-key'] || '');
};

const authHeaders = (apiKey) => {
    const key = cleanKey(apiKey);
    const basic = Buffer.from(`${key}:`).toString('base64');
    return [
        { Authorization: `Basic ${basic}` },
        { Authorization: `Bearer ${key}` }
    ];
};

const cursorFetch = async (url, { apiKey, method = 'GET', body } = {}) => {
    let last = null;
    for (const headers of authHeaders(apiKey)) {
        const response = await fetch(url, {
            method,
            headers: {
                ...headers,
                ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            body: body ? JSON.stringify(body) : undefined
        });
        const text = await response.text();
        let data;
        try { data = text ? JSON.parse(text) : {}; } catch (_) { data = { raw: text }; }
        last = { response, data };
        // Retry the other auth scheme only on auth failures.
        if (response.status !== 401 && response.status !== 403) break;
    }
    return last;
};

const loadCursorSdk = async () => {
    try {
        return await import('@cursor/sdk');
    } catch (err) {
        const e = new Error(`Cursor SDK is not available: ${err.message}`);
        e.code = 'SDK_UNAVAILABLE';
        throw e;
    }
};

const extractAssistantText = (result) => {
    if (!result) return '';
    if (typeof result.result === 'string' && result.result.trim()) return result.result.trim();
    if (typeof result.text === 'string' && result.text.trim()) return result.text.trim();
    if (typeof result.summary === 'string' && result.summary.trim()) return result.summary.trim();
    // Some SDK shapes nest the final assistant message.
    const msgs = result.messages || result.conversation || [];
    if (Array.isArray(msgs)) {
        for (let i = msgs.length - 1; i >= 0; i--) {
            const m = msgs[i];
            if (!m) continue;
            if (m.type === 'assistant' || m.role === 'assistant') {
                const content = m.message?.content || m.content;
                if (typeof content === 'string' && content.trim()) return content.trim();
                if (Array.isArray(content)) {
                    const text = content
                        .filter((b) => b && (b.type === 'text' || typeof b.text === 'string'))
                        .map((b) => b.text || '')
                        .join('')
                        .trim();
                    if (text) return text;
                }
            }
        }
    }
    return '';
};

/**
 * Chat via Cursor SDK (local runtime).
 * This is the correct path for conversational use of Cursor models with a User API Key.
 * Cloud Agents REST (/v1/agents) spins up VMs and is the wrong tool for plain chat.
 */
router.post('/chat', async (req, res) => {
    try {
        const apiKey = extractApiKey(req);
        if (!apiKey) {
            return res.status(401).json({
                error: 'Cursor API key required',
                hint: 'Paste a User API Key from cursor.com/dashboard (starts with crsr_ or key_).'
            });
        }

        const promptText = String(req.body?.prompt || req.body?.text || '').trim();
        if (!promptText) {
            return res.status(400).json({ error: 'prompt is required' });
        }

        const rawModel = String(req.body?.model || '').trim();
        // "default" is a UI placeholder — omit model so Cursor resolves the account default.
        const modelSelection = (!rawModel || rawModel === 'default')
            ? undefined
            : { id: rawModel };
        const agentId = req.body?.agentId ? String(req.body.agentId) : null;
        const cwd = getWorkspaceRoot(req) || path.resolve(__dirname, '../../data/projects/default/code');

        const { Agent, CursorAgentError } = await loadCursorSdk();
        const isAgentMissing = (err) => /not found|AgentNotFound|unknown agent/i.test(err?.message || String(err || ''));

        const createFreshAgent = async () => {
            const createOpts = {
                apiKey,
                local: { cwd },
                name: `DEUS chat ${new Date().toISOString().slice(0, 16)}`
            };
            // Local agents usually require an explicit model; fall back to composer-2.5.
            createOpts.model = modelSelection || { id: 'composer-2.5' };
            const agent = await Agent.create(createOpts);
            const id = agent?.agentId || agent?.id;
            if (id) localAgents.set(id, agent);
            return agent;
        };

        const resolveAgent = async () => {
            let agent = agentId ? localAgents.get(agentId) : null;
            let createdNew = false;

            if (!agent && agentId) {
                try {
                    // Rehydrate across process restarts when possible.
                    agent = await Agent.resume(agentId, { apiKey });
                    localAgents.set(agentId, agent);
                } catch (resumeErr) {
                    // Stale IDs after server restart / disposed agents → just mint a new one.
                    if (!isAgentMissing(resumeErr)) throw resumeErr;
                    console.warn('Cursor agent missing on resume, creating a new one:', agentId);
                    if (agentId) localAgents.delete(agentId);
                    agent = null;
                }
            }

            if (!agent) {
                agent = await createFreshAgent();
                createdNew = true;
            }
            return { agent, createdNew };
        };

        try {
            let { agent, createdNew } = await resolveAgent();
            let run;
            try {
                run = await agent.send(promptText);
            } catch (sendErr) {
                // In-memory handle can go stale even if resume previously worked.
                if (!isAgentMissing(sendErr)) throw sendErr;
                const staleId = agent?.agentId || agent?.id || agentId;
                if (staleId) localAgents.delete(staleId);
                console.warn('Cursor agent missing on send, recreating:', staleId);
                agent = await createFreshAgent();
                createdNew = true;
                // Carry a short continuity hint so the new agent isn't totally blank.
                const continuity = req.body?.workingMemory
                    ? `\n\n[Session continuity — previous working context]\n${String(req.body.workingMemory).slice(0, 4000)}\n[/Session continuity]\n\n`
                    : '';
                run = await agent.send(continuity + promptText);
            }

            const result = await run.wait();
            const text = extractAssistantText(result)
                || (typeof result?.result === 'string' ? result.result : '')
                || '';

            const usage = result?.usage || run?.usage || null;
            const usageSummary = recordUsage(apiKey, {
                provider: 'cursor',
                model: modelSelection?.id || result?.model?.id || null,
                inputTokens: usage?.inputTokens || 0,
                outputTokens: usage?.outputTokens || 0,
                totalTokens: usage?.totalTokens || 0
            });

            if (result?.status === 'error' || result?.status === 'ERROR') {
                return res.status(502).json({
                    error: 'Cursor run failed',
                    status: result.status,
                    detail: text || result?.error || 'The agent run finished with an error.',
                    agentId: agent.agentId || agent.id || null,
                    runId: result?.id || null,
                    usage: usageSummary
                });
            }

            return res.json({
                ok: true,
                text: text || 'The Cursor agent finished but returned no text.',
                status: result?.status || 'FINISHED',
                agentId: agent.agentId || agent.id || null,
                runId: result?.id || null,
                createdNew,
                tokenUsage: usage,
                usage: usageSummary
            });
        } catch (err) {
            const message = err?.message || String(err);
            const isPlanRequired = /plan_required|not available for free/i.test(message);
            // "not found" is recoverable and should not look like an auth failure.
            const status = /api key|unauthorized|401|invalid user api key/i.test(message)
                ? 401
                : (isPlanRequired ? 403 : (isAgentMissing(err) ? 409 : 500));
            console.error('Cursor SDK chat error:', message);
            return res.status(status).json({
                error: message,
                code: isPlanRequired ? 'plan_required' : undefined,
                hint: isPlanRequired
                    ? 'Cursor Cloud Agent is not included on the free plan. Switch to Local (Ollama) in DEUS settings, or upgrade Cursor to Pro.'
                    : (/api key|unauthorized|invalid/i.test(message)
                        ? 'Check that you pasted a User API Key from cursor.com/dashboard → API Keys (crsr_... / key_...). A Pro subscription alone is not enough — the key itself must be pasted into DEUS.'
                        : (isAgentMissing(err)
                            ? 'The previous Cursor agent expired (often after a server restart). Send your message again — a new agent will be created automatically.'
                            : undefined))
            });
        }
    } catch (err) {
        console.error('Cursor /chat error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Validate key + list models (used by the landing settings UI).
router.get('/me', async (req, res) => {
    try {
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });
        const { response, data } = await cursorFetch('https://api.cursor.com/v1/me', { apiKey });
        res.status(response.status).json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Keep Cloud Agents REST proxies for advanced use, with Basic+Bearer auth.
router.post('/agents', async (req, res) => {
    try {
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });
        const { response, data } = await cursorFetch('https://api.cursor.com/v1/agents', {
            apiKey,
            method: 'POST',
            body: req.body
        });
        res.status(response.status).json(data);
    } catch (err) {
        console.error('Cursor Proxy Error:', err);
        res.status(500).json({ error: err.message });
    }
});

router.post('/agents/:agentId/runs', async (req, res) => {
    try {
        const { agentId } = req.params;
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });
        const { response, data } = await cursorFetch(`https://api.cursor.com/v1/agents/${agentId}/runs`, {
            apiKey,
            method: 'POST',
            body: req.body
        });
        res.status(response.status).json(data);
    } catch (err) {
        console.error('Cursor Proxy Error:', err);
        res.status(500).json({ error: err.message });
    }
});

router.get('/agents/:agentId/runs/:runId', async (req, res) => {
    try {
        const { agentId, runId } = req.params;
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });
        const { response, data } = await cursorFetch(
            `https://api.cursor.com/v1/agents/${agentId}/runs/${runId}`,
            { apiKey }
        );
        res.status(response.status).json(data);
    } catch (err) {
        console.error('Cursor Proxy Error:', err);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
