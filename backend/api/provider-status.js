const express = require('express');
const router = express.Router();
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
const {
    detectProviderFromKey,
    summarize,
    setPlan,
    setIdentity,
    recordUsage,
    supportsQuotaTracking,
    QUOTA_TRACKED_PROVIDERS
} = require('../utils/usage-store');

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

const cursorAuthHeaders = (apiKey) => {
    const basic = Buffer.from(`${apiKey}:`).toString('base64');
    return [
        { Authorization: `Basic ${basic}` },
        { Authorization: `Bearer ${apiKey}` }
    ];
};

const fetchWithAuthFallback = async (url, apiKey, { method = 'GET', body, headers = {} } = {}) => {
    let last = null;
    for (const auth of cursorAuthHeaders(apiKey)) {
        const response = await fetch(url, {
            method,
            headers: {
                ...auth,
                ...headers,
                ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            body: body ? JSON.stringify(body) : undefined
        });
        const text = await response.text();
        let data;
        try { data = text ? JSON.parse(text) : {}; } catch (_) { data = { raw: text }; }
        last = { response, data };
        if (response.status !== 401 && response.status !== 403) break;
    }
    return last;
};

const fetchCursorModels = async (apiKey) => {
    const { response, data } = await fetchWithAuthFallback('https://api.cursor.com/v1/models', apiKey);
    if (!response.ok) {
        return { ok: false, status: response.status, error: data.message || data.error || 'Failed to list models', models: [] };
    }
    const rawList = data.items || data.models || data.data || [];
    const models = rawList
        .map((m) => {
            if (typeof m === 'string') return { id: m, displayName: m };
            return {
                id: m.id || m.name,
                displayName: m.displayName || m.name || m.id,
                description: m.description || null,
                aliases: m.aliases || []
            };
        })
        .filter((m) => m.id);
    return { ok: true, models, raw: data };
};

const fetchCursorIdentity = async (apiKey) => {
    const { response, data } = await fetchWithAuthFallback('https://api.cursor.com/v1/me', apiKey);
    if (!response.ok) {
        return { ok: false, status: response.status, error: data.message || data.error || 'Invalid key', identity: null };
    }
    return {
        ok: true,
        identity: {
            apiKeyName: data.apiKeyName || null,
            userEmail: data.userEmail || null,
            userFirstName: data.userFirstName || null,
            userLastName: data.userLastName || null,
            userId: data.userId || null,
            createdAt: data.createdAt || null
        }
    };
};

const fetchOpenAiModels = async (apiKey) => {
    const response = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` }
    });
    const data = await response.json();
    if (!response.ok) return { ok: false, status: response.status, error: data.error?.message || 'OpenAI error', models: [] };
    const models = (data.data || [])
        .map((m) => m.id)
        .filter((id) => id.startsWith('gpt') || id.startsWith('o1') || id.startsWith('o3') || id.startsWith('o4'))
        .map((id) => ({ id, displayName: id }));
    return { ok: true, models };
};

const fetchAnthropicModels = async (apiKey) => {
    const response = await fetch('https://api.anthropic.com/v1/models', {
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
    });
    const data = await response.json();
    if (!response.ok) return { ok: false, status: response.status, error: data.error?.message || 'Anthropic error', models: [] };
    const models = (data.data || [])
        .filter((m) => m.type === 'model')
        .map((m) => ({ id: m.id, displayName: m.display_name || m.id }));
    return { ok: true, models };
};

const fetchGeminiModels = async (apiKey) => {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    const data = await response.json();
    if (!response.ok) return { ok: false, status: response.status, error: data.error?.message || 'Gemini error', models: [] };
    const models = (data.models || [])
        .map((m) => (m.name || '').replace(/^models\//, ''))
        .filter((id) => id.includes('gemini'))
        .map((id) => ({ id, displayName: id }));
    return { ok: true, models };
};

const fetchGroqModels = async (apiKey) => {
    const response = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` }
    });
    const data = await response.json();
    if (!response.ok) return { ok: false, status: response.status, error: data.error?.message || 'Groq error', models: [] };
    const models = (data.data || []).map((m) => ({ id: m.id, displayName: m.id }));
    return { ok: true, models };
};

const fetchDeepseekModels = async (apiKey) => {
    const response = await fetch('https://api.deepseek.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` }
    });
    const data = await response.json();
    if (!response.ok) return { ok: false, status: response.status, error: data.error?.message || 'DeepSeek error', models: [] };
    const models = (data.data || [])
        .map((m) => m.id)
        .filter((id) => id.includes('deepseek'))
        .map((id) => ({ id, displayName: id }));
    return { ok: true, models: models.length ? models : [{ id: 'deepseek-chat', displayName: 'deepseek-chat' }] };
};

// Ordered Z.AI (GLM) chat roster. First entry is the default when none is chosen,
// so GLM-4.5-Flash (free) leads. Text models first, then vision (multimodal) models.
const ZAI_DEFAULT_MODELS = [
    { id: 'glm-4.5-flash', displayName: 'GLM-4.5-Flash (free)' },
    { id: 'glm-4.7-flash', displayName: 'GLM-4.7-Flash (free)' },
    { id: 'glm-5.2', displayName: 'GLM-5.2' },
    { id: 'glm-5.1', displayName: 'GLM-5.1' },
    { id: 'glm-5', displayName: 'GLM-5' },
    { id: 'glm-5-turbo', displayName: 'GLM-5-Turbo' },
    { id: 'glm-4.7', displayName: 'GLM-4.7' },
    { id: 'glm-4.7-flashx', displayName: 'GLM-4.7-FlashX' },
    { id: 'glm-4.6', displayName: 'GLM-4.6' },
    { id: 'glm-4.5', displayName: 'GLM-4.5' },
    { id: 'glm-4.5-x', displayName: 'GLM-4.5-X' },
    { id: 'glm-4.5-air', displayName: 'GLM-4.5-Air' },
    { id: 'glm-4.5-airx', displayName: 'GLM-4.5-AirX' },
    { id: 'glm-4-32b-0414-128k', displayName: 'GLM-4-32B-0414-128K' },
    { id: 'glm-5v-turbo', displayName: 'GLM-5V-Turbo (vision)' },
    { id: 'glm-4.6v', displayName: 'GLM-4.6V (vision)' },
    { id: 'glm-4.6v-flashx', displayName: 'GLM-4.6V-FlashX (vision)' },
    { id: 'glm-4.5v', displayName: 'GLM-4.5V (vision)' },
    { id: 'glm-4.6v-flash', displayName: 'GLM-4.6V-Flash (vision, free)' },
];

const fetchZaiModels = async (apiKey) => {
    const base = process.env.ZAI_BASE_URL || 'https://api.z.ai/api/paas/v4';
    try {
        const response = await fetch(`${base}/models`, {
            headers: { Authorization: `Bearer ${apiKey}` }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            // Key may be valid even if there is no OpenAI-style /models listing — fall back.
            if (response.status === 401 || response.status === 403) {
                return { ok: false, status: response.status, error: data.error?.message || 'Invalid Z.AI API key', models: [] };
            }
            return { ok: true, models: ZAI_DEFAULT_MODELS };
        }
        const models = (data.data || [])
            .map((m) => (typeof m === 'string' ? m : m.id))
            .filter(Boolean)
            .map((id) => ({ id, displayName: id }));
        return { ok: true, models: models.length ? models : ZAI_DEFAULT_MODELS };
    } catch (_) {
        return { ok: true, models: ZAI_DEFAULT_MODELS };
    }
};

const inspectProvider = async (provider, apiKey) => {
    if (provider === 'cursor') {
        const [identityRes, modelsRes] = await Promise.all([
            fetchCursorIdentity(apiKey),
            fetchCursorModels(apiKey)
        ]);
        if (!identityRes.ok && !modelsRes.ok) {
            return {
                ok: false,
                provider,
                error: identityRes.error || modelsRes.error || 'Invalid Cursor API key',
                status: identityRes.status || modelsRes.status || 401
            };
        }
        if (identityRes.ok) setIdentity(apiKey, identityRes.identity, 'cursor');
        return {
            ok: true,
            provider,
            identity: identityRes.identity,
            models: {
                source: modelsRes.ok ? 'live' : 'none',
                allowed: modelsRes.models || [],
                error: modelsRes.ok ? null : modelsRes.error
            },
            usage: summarize(apiKey, { provider: 'cursor', identity: identityRes.identity })
        };
    }

    let modelsRes;
    if (provider === 'openai') modelsRes = await fetchOpenAiModels(apiKey);
    else if (provider === 'anthropic') modelsRes = await fetchAnthropicModels(apiKey);
    else if (provider === 'gemini') modelsRes = await fetchGeminiModels(apiKey);
    else if (provider === 'groq') modelsRes = await fetchGroqModels(apiKey);
    else if (provider === 'deepseek') modelsRes = await fetchDeepseekModels(apiKey);
    else if (provider === 'zai') modelsRes = await fetchZaiModels(apiKey);
    else if (supportsQuotaTracking(provider, apiKey)) {
        return {
            ok: true,
            provider,
            identity: { apiKeyName: `${provider} key` },
            models: { source: 'none', allowed: [], error: null },
            usage: summarize(apiKey, { provider }),
            quotaOnly: true
        };
    }
    else return { ok: false, provider, error: 'Unsupported provider', status: 400 };

    if (!modelsRes.ok) {
        return { ok: false, provider, error: modelsRes.error, status: modelsRes.status || 401 };
    }

    return {
        ok: true,
        provider,
        identity: { apiKeyName: `${provider} key` },
        models: {
            source: 'live',
            allowed: modelsRes.models,
            error: null
        },
        usage: summarize(apiKey, { provider })
    };
};

// Auto-detect provider from key shape + validate + return allowed models + usage meter.
router.post('/inspect', async (req, res) => {
    try {
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });

        const hinted = cleanKey(req.body?.provider || '');
        const detected = detectProviderFromKey(apiKey);
        const provider = hinted || detected;
        if (!provider) {
            return res.status(400).json({
                error: 'Could not detect provider from key',
                hint: 'Cursor keys start with crsr_ / key_. OpenAI sk-, Anthropic sk-ant-, Gemini AIza, Groq gsk_. DeepSeek uses sk- keys — pick DeepSeek in settings first.'
            });
        }

        const result = await inspectProvider(provider, apiKey);
        if (!result.ok) {
            return res.status(result.status || 401).json(result);
        }
        res.json({
            ...result,
            detectedProvider: detected,
            autoSwitched: Boolean(detected && (!hinted || hinted === detected))
        });
    } catch (err) {
        console.error('Provider inspect error:', err);
        res.status(500).json({ error: err.message });
    }
});

router.get('/usage', (req, res) => {
    try {
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });
        const provider = detectProviderFromKey(apiKey) || cleanKey(req.query.provider || '');
        res.json(summarize(apiKey, { provider }));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/record', (req, res) => {
    try {
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });
        const provider = detectProviderFromKey(apiKey) || cleanKey(req.body?.provider || '');
        if (!supportsQuotaTracking(provider, apiKey)) {
            return res.status(400).json({ error: 'Quota tracking not supported for this provider' });
        }
        const summary = recordUsage(apiKey, {
            provider,
            model: req.body?.model,
            inputTokens: req.body?.inputTokens,
            outputTokens: req.body?.outputTokens,
            totalTokens: req.body?.totalTokens
        });
        res.json(summary);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/tracked', (_req, res) => {
    res.json({ providers: [...QUOTA_TRACKED_PROVIDERS] });
});

router.post('/plan', (req, res) => {
    try {
        const apiKey = extractApiKey(req);
        if (!apiKey) return res.status(401).json({ error: 'API key required' });
        const provider = detectProviderFromKey(apiKey) || cleanKey(req.body?.provider || '');
        const summary = setPlan(apiKey, {
            provider,
            planId: req.body?.planId,
            customTokenLimit: req.body?.customTokenLimit,
            customRequestLimit: req.body?.customRequestLimit
        });
        res.json(summary);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
