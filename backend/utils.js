const path = require('path');
const fs = require('fs');

const getWorkspaceRoot = (req) => {
    let wsName = (req.query && req.query.workspaceName) || (req.body && req.body.workspaceName);
    let chatId = wsName || req.headers['x-chat-id'] || (req.query && req.query.chatId) || (req.body && req.body.chatId) || 'default';
    if (typeof chatId !== 'string') chatId = 'default';
    chatId = chatId.trim();
    chatId = path.basename(chatId);
    if (!chatId || chatId === '.' || chatId === '..') chatId = 'default';

    const root = path.resolve(__dirname, '../data/projects', chatId, 'code');
    if (!fs.existsSync(root)) {
        fs.mkdirSync(root, { recursive: true });
    }
    return root;
};

const extractBalancedJson = (text, startIdx) => {
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = startIdx; i < text.length; i++) {
        const c = text[i];
        if (inString) {
            if (escape) escape = false;
            else if (c === '\\') escape = true;
            else if (c === '"') inString = false;
            continue;
        }
        if (c === '"') { inString = true; continue; }
        if (c === '{') depth++;
        if (c === '}') {
            depth--;
            if (depth === 0) return text.slice(startIdx, i + 1);
        }
    }
    return null;
};

const escapeRawNewlinesInJson = (str) => {
    let inString = false;
    let escape = false;
    let out = '';
    for (let i = 0; i < str.length; i++) {
        const c = str[i];
        if (inString) {
            if (escape) {
                out += c;
                escape = false;
            } else if (c === '\\') {
                out += c;
                escape = true;
            } else if (c === '"') {
                out += c;
                inString = false;
            } else if (c === '\n') {
                out += '\\n';
            } else if (c === '\r') {
                // ignore
            } else {
                out += c;
            }
        } else {
            out += c;
            if (c === '"') inString = true;
        }
    }
    return out;
};

const fixInvalidJsonEscapes = (str) => {
    let inString = false;
    let escape = false;
    let out = '';
    for (let i = 0; i < str.length; i++) {
        const c = str[i];
        if (inString) {
            if (escape) {
                if (c === 'u') {
                    out += '\\u';
                    const hex = str.slice(i + 1, i + 5);
                    if (/^[0-9a-fA-F]{4}$/.test(hex)) {
                        out += hex;
                        i += 4;
                    }
                } else if ('"\\/bfnrt'.includes(c)) {
                    out += '\\' + c;
                } else {
                    out += '\\\\' + c;
                }
                escape = false;
            } else if (c === '\\') {
                escape = true;
            } else if (c === '"') {
                out += c;
                inString = false;
            } else {
                out += c;
            }
        } else {
            out += c;
            if (c === '"') inString = true;
        }
    }
    if (escape) out += '\\\\';
    return out;
};

const tryParseToolJson = (jsonStr) => {
    if (!jsonStr) return null;
    const attempts = [
        jsonStr.trim(),
        escapeRawNewlinesInJson(jsonStr.trim()),
        fixInvalidJsonEscapes(jsonStr.trim()),
        fixInvalidJsonEscapes(escapeRawNewlinesInJson(jsonStr.trim())),
    ];
    for (const attempt of attempts) {
        try {
            const parsed = JSON.parse(attempt);
            if (parsed && parsed.name && parsed.arguments !== undefined) return parsed;
        } catch (_) { /* try next */ }
    }
    return null;
};

module.exports = { getWorkspaceRoot, extractBalancedJson, tryParseToolJson };
