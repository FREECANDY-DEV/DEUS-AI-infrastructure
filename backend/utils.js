const path = require('path');
const fs = require('fs');

const projectsDir = path.resolve(__dirname, '../data/projects');

const getChatIdFromReq = (req) => {
    let wsName = (req.query && req.query.workspaceName) || (req.body && req.body.workspaceName);
    let chatId = wsName || req.headers['x-chat-id'] || (req.query && req.query.chatId) || (req.body && req.body.chatId) || 'default';
    if (typeof chatId !== 'string') chatId = 'default';
    chatId = chatId.trim();
    chatId = path.basename(chatId);
    if (!chatId || chatId === '.' || chatId === '..') chatId = 'default';
    return chatId;
};

const getSandboxRoot = (chatId) => {
    // If this chat is a sub-agent, use its parent's code directory
    try {
        const chatJsonPath = path.join(projectsDir, chatId, 'chat.json');
        if (fs.existsSync(chatJsonPath)) {
            const chatMeta = JSON.parse(fs.readFileSync(chatJsonPath, 'utf8'));
            if (chatMeta && chatMeta.parentChatId) {
                return getSandboxRoot(chatMeta.parentChatId);
            }
        }
    } catch (_) {}

    const root = path.resolve(projectsDir, chatId, 'code');
    if (!fs.existsSync(root)) {
        fs.mkdirSync(root, { recursive: true });
    }
    return root;
};

const getWorkspaceMetaPath = (chatId) => path.join(projectsDir, chatId, 'workspace.json');

const readWorkspaceMeta = (chatId) => {
    try {
        const metaPath = getWorkspaceMetaPath(chatId);
        if (fs.existsSync(metaPath)) return JSON.parse(fs.readFileSync(metaPath, 'utf8'));

        // If no workspace meta, check if it's a sub-agent and inherit parent's meta
        const chatJsonPath = path.join(projectsDir, chatId, 'chat.json');
        if (fs.existsSync(chatJsonPath)) {
            const chatMeta = JSON.parse(fs.readFileSync(chatJsonPath, 'utf8'));
            if (chatMeta && chatMeta.parentChatId) {
                return readWorkspaceMeta(chatMeta.parentChatId);
            }
        }
        return null;
    } catch (_) {
        return null;
    }
};

const isInsideWorkspace = (target, root) => {
    const resolvedTarget = path.resolve(target);
    const resolvedRoot = path.resolve(root);
    if (resolvedTarget === resolvedRoot) return true;
    const rel = path.relative(resolvedRoot, resolvedTarget);
    return !rel.startsWith('..') && !path.isAbsolute(rel);
};

const validateExternalWorkspacePath = (rawPath) => {
    if (!rawPath || typeof rawPath !== 'string') {
        return { ok: false, error: 'Path required' };
    }
    const resolved = path.resolve(rawPath.trim());
    if (!path.isAbsolute(resolved)) {
        return { ok: false, error: 'Workspace path must be absolute' };
    }
    if (!fs.existsSync(resolved)) {
        return { ok: false, error: 'Path does not exist' };
    }
    let stat;
    try {
        stat = fs.statSync(resolved);
    } catch (e) {
        return { ok: false, error: e.message };
    }
    if (!stat.isDirectory()) {
        return { ok: false, error: 'Path must be a directory' };
    }
    return { ok: true, path: resolved };
};

const setExternalWorkspacePath = (chatId, rawPath) => {
    const id = path.basename(String(chatId || 'default'));
    const validation = validateExternalWorkspacePath(rawPath);
    if (!validation.ok) return validation;

    const chatDir = path.join(projectsDir, id);
    fs.mkdirSync(chatDir, { recursive: true });
    fs.mkdirSync(path.join(chatDir, 'code'), { recursive: true });

    const meta = {
        externalWorkspacePath: validation.path,
        updatedAt: new Date().toISOString()
    };
    fs.writeFileSync(getWorkspaceMetaPath(id), JSON.stringify(meta, null, 2), 'utf8');
    return { ok: true, path: validation.path, chatId: id };
};

const clearExternalWorkspacePath = (chatId) => {
    const id = path.basename(String(chatId || 'default'));
    const metaPath = getWorkspaceMetaPath(id);
    if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
    return getSandboxRoot(id);
};

const getWorkspaceRoot = (req) => {
    const chatId = getChatIdFromReq(req);
    const meta = readWorkspaceMeta(chatId);
    if (meta && meta.externalWorkspacePath) {
        const validation = validateExternalWorkspacePath(meta.externalWorkspacePath);
        if (validation.ok) return validation.path;
    }
    return getSandboxRoot(chatId);
};

const resolveInWorkspace = (req, reqPath, { permissions = 'workspace' } = {}) => {
    const root = getWorkspaceRoot(req);
    const raw = (reqPath === undefined || reqPath === null || reqPath === '') ? '.' : String(reqPath);
    let targetPath;
    if (path.isAbsolute(raw)) {
        // Auto-correct AI typos in absolute paths that point to a project directory
        const codeMatch = raw.match(/[\\/]data[\\/]projects[\\/][^\\/]+[\\/]code[\\/](.*)/i);
        if (codeMatch && codeMatch[1]) {
            targetPath = path.resolve(root, codeMatch[1].replace(/^[/\\]+/, ''));
        } else {
            targetPath = path.resolve(raw);
        }
    } else {
        const cleaned = raw.replace(/^[/\\]+/, '');
        targetPath = path.resolve(root, cleaned);
    }

    if (permissions !== 'system' && !isInsideWorkspace(targetPath, root)) {
        return {
            ok: false,
            error: 'Path outside workspace. Open a project folder or enable System access.',
            root,
            targetPath
        };
    }
    return { ok: true, root, targetPath };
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
            if (parsed && typeof parsed === 'object') {
                const name = parsed.name || parsed.tool || parsed.action || parsed.function;
                let args = parsed.arguments || parsed.args || parsed.parameters || parsed.params;
                
                // If arguments were flattened into the root JSON object
                if (!args && name) {
                    const clone = { ...parsed };
                    delete clone.name; delete clone.tool; delete clone.action; delete clone.function;
                    args = clone;
                }
                
                if (name && typeof name === 'string') {
                    return {
                        name,
                        arguments: args || {}
                    };
                }
            }
        } catch (_) { /* try next */ }
    }
    return null;
};

module.exports = {
    getChatIdFromReq,
    getSandboxRoot,
    getWorkspaceRoot,
    setExternalWorkspacePath,
    clearExternalWorkspacePath,
    validateExternalWorkspacePath,
    isInsideWorkspace,
    resolveInWorkspace,
    readWorkspaceMeta,
    extractBalancedJson,
    tryParseToolJson
};
