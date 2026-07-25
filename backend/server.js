const express = require('express');
const path = require('path');
const app = express();

process.on('uncaughtException', (err) => {
    console.error('CRITICAL UNCAUGHT EXCEPTION:', err);
    // Prevent server from crashing (specifically useful for node-pty AttachConsole failures)
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

const expressWs = require('express-ws')(app);
const cors = require('cors');
const chokidar = require('chokidar');

const fileRoutes = require('./api/files');
const ollamaRoutes = require('./api/ollama');
const chatRoutes = require('./api/chat');
const chatsApiRoutes = require('./api/chats');
const terminalRoutes = require('./api/terminal');
const systemRoutes = require('./api/system');

app.use(cors());
app.use(express.json({limit: '50mb'}));
app.get('/favicon.ico', (req, res) => res.status(204).end());

app.locals.workspaceRoot = require('path').resolve(__dirname, '..');

const fsEventSockets = new Set();

let fsWatcher = null;
const setupWatcher = (root) => {
    if (fsWatcher) fsWatcher.close();
    
    const internalWorkspaces = require('path').resolve(__dirname, '../data/projects');
    const watchPaths = [root];
    if (root !== internalWorkspaces && !root.startsWith(internalWorkspaces)) {
        watchPaths.push(internalWorkspaces);
    }

    fsWatcher = chokidar.watch(watchPaths, {
        ignored: (p) => {
            if (!p) return false;
            return p.includes('node_modules') || p.includes('.git') || p.includes('.venv') || p.includes('__pycache__') || p.includes('dist');
        },
        persistent: true,
        ignoreInitial: true
    });

    const broadcast = (event, pathStr) => {
        fsEventSockets.forEach(ws => {
            if (ws.readyState === 1) {
                ws.send(JSON.stringify({ type: 'fs-event', event, path: pathStr }));
            }
        });
    };

    fsWatcher
        .on('add', p => broadcast('add', p))
        .on('change', p => broadcast('change', p))
        .on('unlink', p => broadcast('unlink', p))
        .on('addDir', p => broadcast('addDir', p))
        .on('unlinkDir', p => broadcast('unlinkDir', p))
        .on('error', error => console.error(`Watcher error: ${error}`));
};

setupWatcher(app.locals.workspaceRoot);

// --- API Routes ---
const {
    getChatIdFromReq,
    getWorkspaceRoot,
    setExternalWorkspacePath,
    clearExternalWorkspacePath,
    readWorkspaceMeta
} = require('./utils');

app.post('/api/workspace', (req, res) => {
    const { path: newPath, reset } = req.body || {};
    const chatId = getChatIdFromReq(req);

    if (reset) {
        const sandboxRoot = clearExternalWorkspacePath(chatId);
        app.locals.workspaceRoot = sandboxRoot;
        setupWatcher(sandboxRoot);
        return res.json({ success: true, workspaceRoot: sandboxRoot, chatId, mode: 'sandbox' });
    }

    if (!newPath) {
        return res.status(400).json({ error: 'Path required' });
    }

    const result = setExternalWorkspacePath(chatId, newPath);
    if (!result.ok) {
        return res.status(400).json({ error: result.error });
    }

    app.locals.workspaceRoot = result.path;
    setupWatcher(result.path);
    res.json({
        success: true,
        workspaceRoot: result.path,
        chatId: result.chatId,
        mode: 'external'
    });
});

app.get('/api/workspace', (req, res) => {
    const chatId = getChatIdFromReq(req);
    const root = getWorkspaceRoot(req);
    const meta = readWorkspaceMeta(chatId);
    res.json({
        workspaceRoot: root,
        chatId,
        mode: meta?.externalWorkspacePath ? 'external' : 'sandbox'
    });
});

app.post('/api/open-folder', (req, res) => {
    const { path } = req.body;
    if (!path) return res.status(400).json({ error: 'Path required' });
    const { exec } = require('child_process');
    let command;
    if (process.platform === 'win32') {
        const winPath = path.replace(/\//g, '\\');
        command = `explorer "${winPath}"`;
    } else if (process.platform === 'darwin') {
        command = `open "${path}"`;
    } else {
        command = `xdg-open "${path}"`;
    }
    exec(command, (err) => {
        // Windows explorer.exe returns exit code 1 even when it opens successfully —
        // treat that as success instead of surfacing a bogus 500.
        if (err && process.platform !== 'win32') return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

app.get('/api/providers/:provider/models', async (req, res) => {
    const provider = req.params.provider;
    const apiKeysHeader = req.headers['x-api-keys'];
    let apiKey = null;
    try {
        if (apiKeysHeader) apiKey = JSON.parse(apiKeysHeader)[provider];
    } catch(e) {}
    
    if (!apiKey) return res.status(401).json({ error: 'API key required' });

    try {
        const fetchFn = typeof fetch !== 'undefined' ? fetch : (await import('node-fetch')).default;
        
        if (provider === 'anthropic') {
            const response = await fetchFn('https://api.anthropic.com/v1/models', {
                headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
            });
            const data = await response.json();
            if (!response.ok) return res.status(response.status).json(data);
            const models = data.data.filter(m => m.type === 'model').map(m => m.id);
            return res.json({ models });
            
        } else if (provider === 'openai') {
            const response = await fetchFn('https://api.openai.com/v1/models', {
                headers: { 'Authorization': `Bearer ${apiKey}` }
            });
            const data = await response.json();
            if (!response.ok) return res.status(response.status).json(data);
            const models = data.data.map(m => m.id).filter(id => id.startsWith('gpt') || id.startsWith('o1') || id.startsWith('o3'));
            return res.json({ models });
            
        } else if (provider === 'groq') {
            const response = await fetchFn('https://api.groq.com/openai/v1/models', {
                headers: { 'Authorization': `Bearer ${apiKey}` }
            });
            const data = await response.json();
            if (!response.ok) return res.status(response.status).json(data);
            const models = data.data.map(m => m.id);
            return res.json({ models });

        } else if (provider === 'zai') {
            const zaiBase = process.env.ZAI_BASE_URL || 'https://api.z.ai/api/paas/v4';
            const fallback = ['glm-4.5-flash', 'glm-4.7-flash', 'glm-5.2', 'glm-5.1', 'glm-5', 'glm-5-turbo', 'glm-4.7', 'glm-4.7-flashx', 'glm-4.6', 'glm-4.5', 'glm-4.5-x', 'glm-4.5-air', 'glm-4.5-airx', 'glm-4-32b-0414-128k', 'glm-5v-turbo', 'glm-4.6v', 'glm-4.6v-flashx', 'glm-4.5v', 'glm-4.6v-flash'];
            try {
                const response = await fetchFn(`${zaiBase}/models`, {
                    headers: { 'Authorization': `Bearer ${apiKey}` }
                });
                if (!response.ok) {
                    if (response.status === 401 || response.status === 403) {
                        const data = await response.json().catch(() => ({}));
                        return res.status(response.status).json(data);
                    }
                    return res.json({ models: fallback });
                }
                const data = await response.json().catch(() => ({}));
                const models = (data.data || []).map(m => (typeof m === 'string' ? m : m.id)).filter(Boolean);
                return res.json({ models: models.length ? models : fallback });
            } catch (_) {
                return res.json({ models: fallback });
            }

        } else if (provider === 'gemini') {
            const response = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
            const data = await response.json();
            if (!response.ok) return res.status(response.status).json(data);
            const models = data.models.map(m => m.name.replace('models/', '')).filter(id => id.includes('gemini'));
            return res.json({ models });

        } else if (provider === 'cursor') {
            // Cursor docs: prefer Basic auth (-u KEY:), fall back to Bearer.
            const cleanKey = String(apiKey).replace(/[^\x20-\x7E]/g, '').trim();
            const basic = Buffer.from(`${cleanKey}:`).toString('base64');
            let response = await fetchFn('https://api.cursor.com/v1/models', {
                headers: { 'Authorization': `Basic ${basic}` }
            });
            if (response.status === 401 || response.status === 403) {
                response = await fetchFn('https://api.cursor.com/v1/models', {
                    headers: { 'Authorization': `Bearer ${cleanKey}` }
                });
            }
            const data = await response.json();
            if (!response.ok) return res.status(response.status).json(data);
            // Response shape: { items: [{ id, displayName, ... }] } (also tolerate models/data).
            const rawList = data.items || data.models || data.data || [];
            const models = rawList
                .map(m => (typeof m === 'string' ? m : (m.id || m.name)))
                .filter(Boolean);
            return res.json({ models });
        }
        
        return res.status(400).json({ error: 'Dynamic models not supported for ' + provider });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

const configRoutes = require('./api/config');
const archiveRoutes = require('./api/archive');

app.use('/api/files', fileRoutes);
app.use('/api/ollama', ollamaRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/web-search', require('./api/web-search'));
app.use('/api/archive', archiveRoutes);
app.use('/api/chats', chatsApiRoutes);
app.use('/api/config', configRoutes);
app.use('/api/system', systemRoutes);
app.use('/api/bounty', require('./api/bounty'));
app.use('/api/cursor', require('./api/cursor'));
app.use('/api/providers', require('./api/provider-status'));
terminalRoutes(app);

const tasksApi = require('./api/tasks');
app.use('/api/tasks', tasksApi.router);
app.use('/api/pending-writes', require('./api/pending-writes'));
app.use('/api/notebook', require('./api/notebook'));
app.use('/api/ctf', require('./api/ctf_solver'));

app.ws('/api/fs-events', (ws, req) => {
    fsEventSockets.add(ws);
    ws.on('close', () => fsEventSockets.delete(ws));
});

const taskEventSockets = new Set();
app.ws('/api/task-events', (ws, req) => {
    taskEventSockets.add(ws);
    ws.on('close', () => taskEventSockets.delete(ws));
});

global.broadcastTaskWebSocket = (eventType, payload) => {
    taskEventSockets.forEach(ws => {
        if (ws.readyState === 1) {
            ws.send(JSON.stringify({ type: eventType, payload }));
        }
    });
};

// --- Frontend Serving ---

app.use('/workspace', (req, res, next) => {
    express.static(getWorkspaceRoot(req))(req, res, next);
});

app.get('/api/workspace/detect-preview', async (req, res) => {
    try {
        const chatId = getChatIdFromReq(req);
        const root = getWorkspaceRoot(req);
        const querySuffix = chatId && chatId !== 'default' ? `?chatId=${chatId}` : '';
        
        // 1. HIGHEST PRIORITY: Check active running tasks and PTY terminal outputs for running web server URLs (e.g. Flask on 5000)
        try {
            const { getPtyTasks } = require('./api/terminal');
            const ptyList = getPtyTasks ? getPtyTasks(chatId) : [];
            for (const t of ptyList) {
                const output = String(t.output || t.lastOutput || '');
                const outputUrlMatch = output.match(/http:\/\/(?:127\.0\.0\.1|localhost):(\d{2,5})/i);
                if (outputUrlMatch && outputUrlMatch[1] !== '3001') {
                    return res.json({ url: `http://127.0.0.1:${outputUrlMatch[1]}`, type: 'server' });
                }
            }
        } catch (_) {}

        // 2. SECONDARY PRIORITY: Standalone workspace HTML files
        const fs = require('fs').promises;
        const files = await fs.readdir(root).catch(() => []);
        const htmlPriority = ['cube.html', 'plot.html', 'chart.html', 'visualization.html', 'index.html'];
        for (const target of htmlPriority) {
            if (files.includes(target)) {
                return res.json({ url: `http://localhost:3001/workspace/${target}${querySuffix}`, type: 'html', file: target });
            }
        }

        const anyHtml = files.find(f => f.endsWith('.html'));
        if (anyHtml) {
            return res.json({ url: `http://localhost:3001/workspace/${anyHtml}${querySuffix}`, type: 'html', file: anyHtml });
        }

        return res.json({ url: 'http://127.0.0.1:3000', type: 'default' });
    } catch (e) {
        return res.json({ url: 'http://127.0.0.1:3000', type: 'error' });
    }
});

// 1. Serve Landing Page assets
app.use('/readme-assets', express.static(path.join(__dirname, '../readme-assets')));
app.use(express.static(path.join(__dirname, '../landing')));

// 2. Serve PRO IDE assets under /pro
app.use('/pro', express.static(path.join(__dirname, '../frontend/dist')));

// 3. Catch-all for /pro SPA routes only — never serve index.html for missing .js/.css assets
app.get(/^\/pro(\/.*)?$/, (req, res, next) => {
    const subPath = req.path.replace(/^\/pro\/?/, '') || '';
    const base = subPath.split('/').pop() || '';
    if (base.includes('.')) {
        return res.status(404).type('text/plain').send('Not found');
    }
    res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

// 4. Catch-all for Landing Page routing.
// Never serve index.html for missing static assets (.js/.css/.png/…): returning
// HTML with a 200 makes the browser execute the page as a script — the source of
// "Uncaught SyntaxError: Unexpected token '<'" for workspace-relative scripts that
// don't exist. Those must 404 cleanly so the browser reports a load failure instead.
app.get(/.*/, (req, res) => {
    const base = (req.path.split('/').pop() || '');
    if (base.includes('.')) {
        return res.status(404).type('text/plain').send('Not found');
    }
    res.sendFile(path.join(__dirname, '../landing/index.html'));
});

const PORT = process.env.PORT || 3001;

// --- Zombie prevention: single-instance PID lock ---------------------------
// Every start records its PID. A new start kills a still-alive previous DEUS
// server (leftover from a crash/restart) before binding the port, so old
// instances can never pile up as memory-eating zombies. Only touches our own
// recorded PID — never other node/Cursor processes, chats, or data.
const pidLockFile = path.join(__dirname, 'data', '.deus-server.pid');
function reapPreviousInstance() {
    try {
        const fsSync = require('fs');
        if (!fsSync.existsSync(pidLockFile)) return;
        const prev = parseInt(fsSync.readFileSync(pidLockFile, 'utf8').trim(), 10);
        if (Number.isFinite(prev) && prev > 0 && prev !== process.pid) {
            try { process.kill(prev, 0); } catch (_) { return; } // not alive → nothing to do
            try {
                if (process.platform === 'win32') {
                    require('child_process').execSync(`taskkill /PID ${prev} /T /F`, { stdio: 'ignore', windowsHide: true });
                } else {
                    process.kill(prev, 'SIGKILL');
                }
                console.log(`[deus] reaped previous server instance PID ${prev}`);
            } catch (_) { /* ignore */ }
        }
    } catch (_) { /* ignore */ }
}
function writePidLock() {
    try {
        const fsSync = require('fs');
        fsSync.mkdirSync(path.dirname(pidLockFile), { recursive: true });
        fsSync.writeFileSync(pidLockFile, String(process.pid), 'utf8');
    } catch (_) { /* ignore */ }
}
function clearPidLock() {
    try {
        const fsSync = require('fs');
        if (fsSync.existsSync(pidLockFile)) {
            const cur = parseInt(fsSync.readFileSync(pidLockFile, 'utf8').trim(), 10);
            if (cur === process.pid) fsSync.unlinkSync(pidLockFile);
        }
    } catch (_) { /* ignore */ }
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    try { process.on(sig, () => { clearPidLock(); process.exit(0); }); } catch (_) {}
}
process.on('exit', clearPidLock);

reapPreviousInstance();
writePidLock();

const server = app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`[deus] port ${PORT} still in use — retrying once after reaping...`);
    reapPreviousInstance();
    setTimeout(() => {
      try { server.listen(PORT); } catch (_) {}
    }, 800);
  } else {
    console.error('[deus] server listen error:', err);
  }
});