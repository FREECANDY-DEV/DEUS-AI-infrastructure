const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const usageFile = path.resolve(__dirname, '../data/usage.json');

const PLAN_PRESETS = {
    cursor: {
        pro: { id: 'pro', label: 'Cursor Pro', tokenLimit: 8_000_000, requestLimit: 500 },
        pro_plus: { id: 'pro_plus', label: 'Cursor Pro+', tokenLimit: 24_000_000, requestLimit: 1500 },
        ultra: { id: 'ultra', label: 'Cursor Ultra', tokenLimit: 160_000_000, requestLimit: 5000 },
        custom: { id: 'custom', label: 'Custom', tokenLimit: 10_000_000, requestLimit: 1000 }
    },
    openai: {
        default: { id: 'default', label: 'OpenAI', tokenLimit: 2_000_000, requestLimit: 1000 }
    },
    anthropic: {
        default: { id: 'default', label: 'Anthropic', tokenLimit: 2_000_000, requestLimit: 1000 }
    },
    gemini: {
        free: { id: 'free', label: 'Gemini Free', tokenLimit: 1_000_000, requestLimit: 250 },
        paid: { id: 'paid', label: 'Gemini Paid', tokenLimit: 10_000_000, requestLimit: 2000 }
    },
    groq: {
        default: { id: 'default', label: 'Groq', tokenLimit: 500_000, requestLimit: 1000 }
    },
    deepseek: {
        default: { id: 'default', label: 'DeepSeek', tokenLimit: 2_000_000, requestLimit: 1000 }
    },
    zai: {
        default: { id: 'default', label: 'Z.AI (GLM)', tokenLimit: 2_000_000, requestLimit: 1000 }
    }
};

const QUOTA_TRACKED_PROVIDERS = new Set(['cursor', 'openai', 'anthropic', 'gemini', 'groq', 'deepseek', 'zai']);

const supportsQuotaTracking = (provider, apiKey) => {
    const p = provider || detectProviderFromKey(apiKey);
    return Boolean(p && QUOTA_TRACKED_PROVIDERS.has(p));
};

const ensureStore = () => {
    const dir = path.dirname(usageFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(usageFile)) {
        fs.writeFileSync(usageFile, JSON.stringify({ keys: {} }, null, 2), 'utf8');
    }
};

const readStore = () => {
    try {
        ensureStore();
        return JSON.parse(fs.readFileSync(usageFile, 'utf8'));
    } catch (_) {
        return { keys: {} };
    }
};

const writeStore = (store) => {
    ensureStore();
    fs.writeFileSync(usageFile, JSON.stringify(store, null, 2), 'utf8');
};

const keyFingerprint = (apiKey) => {
    const clean = String(apiKey || '').trim();
    if (!clean) return null;
    return crypto.createHash('sha256').update(clean).digest('hex').slice(0, 16);
};

const detectProviderFromKey = (apiKey) => {
    const k = String(apiKey || '').trim();
    if (!k) return null;
    if (/^crsr_/i.test(k) || /^key_/i.test(k)) return 'cursor';
    if (/^sk-ant-/i.test(k)) return 'anthropic';
    if (/^gsk_/i.test(k)) return 'groq';
    if (/^AIza/i.test(k)) return 'gemini';
    if (k.includes('.') && k.length >= 20) return 'zai';
    if (/^sk-/i.test(k)) return 'openai';
    return null;
};

const emptyUsage = (provider = null) => ({
    provider,
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    lastModel: null,
    identity: null,
    planId: provider === 'cursor' ? 'pro' : provider === 'gemini' ? 'free' : 'default',
    customTokenLimit: null,
    customRequestLimit: null,
    updatedAt: null
});

const getRecord = (apiKey) => {
    const fp = keyFingerprint(apiKey);
    if (!fp) return emptyUsage();
    const store = readStore();
    return store.keys[fp] || emptyUsage(detectProviderFromKey(apiKey));
};

const saveRecord = (apiKey, record) => {
    const fp = keyFingerprint(apiKey);
    if (!fp) return null;
    const store = readStore();
    store.keys[fp] = {
        ...record,
        fingerprint: fp,
        updatedAt: new Date().toISOString()
    };
    writeStore(store);
    return store.keys[fp];
};

const resolvePlan = (provider, record) => {
    const presets = PLAN_PRESETS[provider] || {};
    const planId = record.planId || (provider === 'cursor' ? 'pro' : 'default');
    const base = presets[planId] || presets.default || presets.pro || {
        id: 'custom',
        label: 'Custom',
        tokenLimit: 1_000_000,
        requestLimit: 500
    };
    return {
        ...base,
        tokenLimit: record.customTokenLimit || base.tokenLimit,
        requestLimit: record.customRequestLimit || base.requestLimit
    };
};

const summarize = (apiKey, overrides = {}) => {
    const provider = overrides.provider || detectProviderFromKey(apiKey);
    const record = { ...getRecord(apiKey), ...overrides, provider };
    const plan = resolvePlan(provider, record);
    const usedTokens = Number(record.totalTokens || 0);
    const usedRequests = Number(record.requests || 0);
    const tokenPct = plan.tokenLimit > 0 ? Math.min(100, Math.round((usedTokens / plan.tokenLimit) * 100)) : 0;
    const requestPct = plan.requestLimit > 0 ? Math.min(100, Math.round((usedRequests / plan.requestLimit) * 100)) : 0;
    const percentUsed = Math.max(tokenPct, requestPct);
    return {
        provider,
        fingerprint: keyFingerprint(apiKey),
        identity: record.identity || null,
        plan,
        availablePlans: Object.values(PLAN_PRESETS[provider] || {}),
        usage: {
            requests: usedRequests,
            inputTokens: Number(record.inputTokens || 0),
            outputTokens: Number(record.outputTokens || 0),
            totalTokens: usedTokens,
            lastModel: record.lastModel || null,
            updatedAt: record.updatedAt || null
        },
        meter: {
            percentUsed,
            tokenPercent: tokenPct,
            requestPercent: requestPct,
            tokensRemaining: Math.max(0, plan.tokenLimit - usedTokens),
            requestsRemaining: Math.max(0, plan.requestLimit - usedRequests),
            source: 'local_tracked',
            note: provider === 'cursor'
                ? 'Usage is tracked from your Cursor chats in DEUS. Official remaining quota is also visible in the Cursor dashboard.'
                : 'Usage is tracked from chats in DEUS for this API key.'
        }
    };
};

const recordUsage = (apiKey, { provider, model, inputTokens = 0, outputTokens = 0, totalTokens = 0, identity } = {}) => {
    const detected = detectProviderFromKey(apiKey) || provider || null;
    const current = getRecord(apiKey);
    const inTok = Number(inputTokens) || 0;
    const outTok = Number(outputTokens) || 0;
    let total = Number(totalTokens) || 0;
    if (!total && (inTok || outTok)) total = inTok + outTok;

    const next = {
        ...emptyUsage(detected),
        ...current,
        provider: detected || current.provider,
        requests: Number(current.requests || 0) + 1,
        inputTokens: Number(current.inputTokens || 0) + inTok,
        outputTokens: Number(current.outputTokens || 0) + outTok,
        totalTokens: Number(current.totalTokens || 0) + total,
        lastModel: model || current.lastModel || null,
        identity: identity || current.identity || null
    };
    saveRecord(apiKey, next);
    return summarize(apiKey);
};

const setPlan = (apiKey, { planId, customTokenLimit, customRequestLimit, identity, provider } = {}) => {
    const current = getRecord(apiKey);
    const next = {
        ...emptyUsage(detectProviderFromKey(apiKey) || provider),
        ...current,
        provider: detectProviderFromKey(apiKey) || provider || current.provider,
        planId: planId || current.planId,
        customTokenLimit: customTokenLimit != null ? Number(customTokenLimit) : current.customTokenLimit,
        customRequestLimit: customRequestLimit != null ? Number(customRequestLimit) : current.customRequestLimit,
        identity: identity || current.identity || null
    };
    saveRecord(apiKey, next);
    return summarize(apiKey);
};

const setIdentity = (apiKey, identity, provider) => {
    const current = getRecord(apiKey);
    const next = {
        ...emptyUsage(detectProviderFromKey(apiKey) || provider),
        ...current,
        provider: detectProviderFromKey(apiKey) || provider || current.provider,
        identity: identity || current.identity
    };
    saveRecord(apiKey, next);
    return summarize(apiKey);
};

module.exports = {
    PLAN_PRESETS,
    QUOTA_TRACKED_PROVIDERS,
    supportsQuotaTracking,
    detectProviderFromKey,
    keyFingerprint,
    getRecord,
    summarize,
    recordUsage,
    setPlan,
    setIdentity
};
