const express = require('express');
const router = express.Router();

// Central store for running tasks
// Map: taskId -> { process: ChildProcess, command, cwd, startTime, status, output: string[] }
global.activeTasks = new Map();

// Helper to broadcast to frontend via websocket
const broadcastTaskEvent = (eventType, payload) => {
    if (global.broadcastTaskWebSocket) {
        global.broadcastTaskWebSocket(eventType, payload);
    }
};

router.get('/', (req, res) => {
    const chatId = (req.query && req.query.chatId) || null;
    res.json(listRunningProcesses(chatId));
});

function listRunningProcesses(filterChatId = null) {
    try {
        const { pruneStaleAgentTools } = require('../utils/cursor-shell-tracker');
        pruneStaleAgentTools();
    } catch (_) { /* optional */ }

    const chatFilter = filterChatId ? String(filterChatId) : null;
    const tasks = Array.from(global.activeTasks.entries())
        .filter(([, t]) => t.status === 'running')
        .filter(([, t]) => !chatFilter || String(t.chatId || '') === chatFilter)
        .map(([id, t]) => ({
        id,
        command: t.command,
        cwd: t.cwd,
        startTime: t.startTime,
        status: t.status,
        pid: t.process && t.process.pid ? t.process.pid : null,
        source: t.source || 'background',
        chatId: t.chatId || null,
        outputLength: (t.output || []).length,
        kind: 'task',
    }));

    const agents = [];
    if (global.activeToolProcesses) {
        for (const [toolId, child] of global.activeToolProcesses.entries()) {
            if (!child || child.killed) continue;
            if (global.deusUserStoppedToolIds && global.deusUserStoppedToolIds.has(String(toolId))) continue;
            const agentChatId = child.__deusChatId || null;
            if (chatFilter && String(agentChatId || '') !== chatFilter) continue;
            agents.push({
                id: `agent-${toolId}`,
                toolCallId: toolId,
                command: child.__deusCommand || '(agent command)',
                cwd: child.__deusCwd || '',
                startTime: child.__deusStartTime || null,
                status: 'running',
                pid: child.pid || null,
                source: 'agent',
                chatId: agentChatId,
                outputLength: 0,
                kind: 'agent',
            });
        }
    }

    let ptyList = [];
    try {
        const { getPtyTasks } = require('./terminal');
        if (getPtyTasks) ptyList = getPtyTasks(chatFilter);
    } catch (_) {}

    return [...agents, ...tasks, ...ptyList].sort((a, b) => String(b.startTime || '').localeCompare(String(a.startTime || '')));
}

function resolveAgentToolEntry(rawId) {
    if (!global.activeToolProcesses) return { toolId: null, child: null };
    let id = String(rawId || '');
    if (id.startsWith('agent-')) id = id.slice('agent-'.length);
    if (global.activeToolProcesses.has(id)) {
        return { toolId: id, child: global.activeToolProcesses.get(id) };
    }
    // Fuzzy match — Cursor call ids sometimes don't match the UI id exactly
    for (const [k, child] of global.activeToolProcesses.entries()) {
        if (!k) continue;
        if (k === id || k.endsWith(id) || id.endsWith(k) || String(k).includes(id) || id.includes(String(k))) {
            return { toolId: k, child };
        }
    }
    return { toolId: id || null, child: null };
}

/**
 * @param {string} id
 * @param {{ pid?: number|string, command?: string }=} extras
 */
function killProcessById(id, extras = {}) {
    const { forceKillPid, forceKillByCommandNeedles } = require('../utils/force-kill');
    const { stopTrackedTool, killCommandThoroughly } = require('../utils/cursor-shell-tracker');
    const fallbackPid = extras.pid != null ? Number(extras.pid) : null;
    const fallbackCommand = extras.command || '';

    const raw = String(id || '');
    const looksAgent = raw.startsWith('agent-') || raw.startsWith('tool-') || (global.activeToolProcesses && global.activeToolProcesses.has(raw));

    if (looksAgent || raw.startsWith('agent-')) {
        try {
            const { toolId, child } = resolveAgentToolEntry(raw.startsWith('agent-') ? raw : `agent-${raw}`);
            if (child && toolId) {
                if (child.__deusSource === 'cursor-agent') {
                    const result = stopTrackedTool(toolId);
                    if (result.remaining && result.remaining.length) {
                        killCommandThoroughly(child.__deusCommand || fallbackCommand || '', null);
                    }
                } else {
                    const command = child.__deusCommand || fallbackCommand || '';
                    const pid = child.pid || fallbackPid;
                    if (pid) forceKillPid(pid);
                    if (command) killCommandThoroughly(command, pid);
                    if (global.activeToolProcesses) global.activeToolProcesses.delete(toolId);
                    broadcastTaskEvent('tool-stopped', { toolCallId: toolId, code: null, signal: 'SIGKILL', killedByUser: true, chatId: child.__deusChatId || null });
                    broadcastTaskEvent('task-stopped', { id: `agent-${toolId}`, status: 'killed', chatId: child.__deusChatId || null });
                }
                // Always also honor explicit PID from UI (tracked pid can be stale)
                if (fallbackPid) forceKillPid(fallbackPid);
                if (fallbackCommand) {
                    forceKillByCommandNeedles(
                        fallbackCommand.match(/[^\s"'\\/]+\.(?:py|js|mjs|ps1|bat|cmd)\b/gi) || [fallbackCommand.slice(0, 40)]
                    );
                }
                return { ok: true };
            }

            // Not in map — still kill by PID/command from the UI (fixes the console 404 case)
            let killed = false;
            if (fallbackPid) killed = forceKillPid(fallbackPid) || killed;
            if (fallbackCommand) {
                const needles = fallbackCommand.match(/[^\s"'\\/]+\.(?:py|js|mjs|ps1|bat|cmd)\b/gi) || [];
                if (needles.length) forceKillByCommandNeedles(needles);
                else if (fallbackCommand.length >= 6) forceKillByCommandNeedles([fallbackCommand.slice(0, 48)]);
                killed = true;
            }
            if (killed) {
                broadcastTaskEvent('task-stopped', { id: raw.startsWith('agent-') ? raw : `agent-${raw}`, status: 'killed', killedByUser: true });
                return { ok: true, orphan: true };
            }
            return { ok: false, status: 404, error: 'Agent process not found' };
        } catch (e) {
            return { ok: false, status: 500, error: e.message };
        }
    }

    // Terminal (pty) sessions — id format: pty-<paneId>
    if (raw.startsWith('pty-')) {
        try {
            const { ptySessions } = require('./terminal');
            const paneId = raw.slice('pty-'.length);
            const session = ptySessions && ptySessions.get(paneId);
            if (session) {
                clearTimeout(session.reapTimer);
                const pid = (session.ptyProcess && session.ptyProcess.pid) || fallbackPid;
                try { if (session.ptyProcess) session.ptyProcess.kill(); } catch (_) {}
                if (pid) { try { forceKillPid(pid); } catch (_) {} }
                if (session.ws) { try { session.ws.close(); } catch (_) {} }
                ptySessions.delete(paneId);
                broadcastTaskEvent('task-stopped', { id: raw, status: 'killed', killedByUser: true });
                return { ok: true };
            }
            // Session already gone — still honor an explicit PID from the UI
            if (fallbackPid && forceKillPid(fallbackPid)) return { ok: true, orphan: true };
            return { ok: true, orphan: true }; // Nothing to kill — treat as success, not 404
        } catch (e) {
            return { ok: false, status: 500, error: e.message };
        }
    }

    const task = global.activeTasks.get(id);
    if (!task) {
        if (fallbackPid && forceKillPid(fallbackPid)) return { ok: true, orphan: true };
        return { ok: false, status: 404, error: 'Task not found' };
    }
    try {
        const command = task.command || fallbackCommand || '';
        const pid = (task.process && task.process.pid) || fallbackPid;
        if (pid) forceKillPid(pid);
        try {
            if (command) killCommandThoroughly(command, pid);
        } catch (_) {}
        task.status = 'killed';
        task.process = null;
        broadcastTaskEvent('task-stopped', { id, status: 'killed', chatId: task.chatId || null });
        return { ok: true };
    } catch (e) {
        return { ok: false, status: 500, error: e.message };
    }
}

function killAllForChat(chatId = null, { forceAll = false } = {}) {
    const chatFilter = chatId && !forceAll ? String(chatId) : null;
    const results = [];

    if (global.activeToolProcesses) {
        const { stopTrackedTool, killCommandThoroughly } = require('../utils/cursor-shell-tracker');
        for (const [toolId, child] of [...global.activeToolProcesses.entries()]) {
            const childChat = child?.__deusChatId != null ? String(child.__deusChatId) : '';
            // Important: orphans (empty chatId) used to be skipped and survived Stop
            if (chatFilter && childChat && childChat !== chatFilter) continue;
            try {
                if (child && child.__deusSource === 'cursor-agent') {
                    results.push({ id: `agent-${toolId}`, ...stopTrackedTool(toolId) });
                } else {
                    results.push({ id: `agent-${toolId}`, ...killProcessById(`agent-${toolId}`, { pid: child?.pid, command: child?.__deusCommand }) });
                }
                if (child?.__deusCommand) killCommandThoroughly(child.__deusCommand, child.pid);
                if (child?.pid) {
                    const { forceKillPid } = require('../utils/force-kill');
                    forceKillPid(child.pid);
                }
            } catch (e) {
                results.push({ id: `agent-${toolId}`, ok: false, error: e.message });
            }
        }
    }

    for (const [id, task] of global.activeTasks.entries()) {
        if (task.status !== 'running') continue;
        const taskChat = task.chatId != null ? String(task.chatId) : '';
        if (chatFilter && taskChat && taskChat !== chatFilter) continue;
        results.push({ id, ...killProcessById(id, { pid: task.process?.pid, command: task.command }) });
    }

    // Terminal (pty) sessions — paneId format: <chatId>-<tabId>-<shell>
    try {
        const { ptySessions, chatIdFromPaneId } = require('./terminal');
        if (ptySessions) {
            for (const [paneId] of [...ptySessions.entries()]) {
                const cId = chatIdFromPaneId(paneId);
                if (chatFilter && cId && cId !== 'default' && String(cId) !== chatFilter) continue;
                results.push({ id: `pty-${paneId}`, ...killProcessById(`pty-${paneId}`) });
            }
        }
    } catch (_) {}

    return results;
}

router.post('/kill-all', (req, res) => {
    const chatId = (req.query && req.query.chatId) || (req.body && req.body.chatId) || null;
    const forceAll = String(req.query?.forceAll || req.body?.forceAll || '') === '1' || req.body?.forceAll === true;
    const results = killAllForChat(chatId, { forceAll: forceAll || !chatId });
    console.log('[tasks] kill-all', { chatId, forceAll, killed: results.filter(r => r.ok).length, results });
    res.json({ success: true, killed: results.filter(r => r.ok).length, results });
});

// Return the buffered output for a task (fallback if the client missed live events).
router.get('/:id/output', (req, res) => {
    const task = global.activeTasks.get(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json({
        id: task.id,
        status: task.status,
        output: (task.output || []).join('')
    });
});

router.post('/:id/kill', (req, res) => {
    const extras = {
        pid: req.body?.pid,
        command: req.body?.command,
    };
    console.log('[tasks] kill', req.params.id, extras, 'tracked=', global.activeToolProcesses ? [...global.activeToolProcesses.keys()] : []);
    const result = killProcessById(req.params.id, extras);
    if (!result.ok) return res.status(result.status || 500).json({ error: result.error });
    res.json({ success: true, message: 'Process stopped', ...result });
});

const { getWorkspaceRoot } = require('../utils');
const { execSync } = require('child_process');

// Cache resolved interpreter paths so we don't probe the system on every run.
const interpreterCache = {};

// Find the first interpreter binary that actually exists on this machine.
const resolveInterpreter = (candidates) => {
    const key = candidates.join('|');
    if (interpreterCache[key] !== undefined) return interpreterCache[key];
    const probe = process.platform === 'win32' ? 'where' : 'command -v';
    for (const cand of candidates) {
        try {
            execSync(`${probe} ${cand}`, { stdio: 'ignore' });
            interpreterCache[key] = cand;
            return cand;
        } catch (_) { /* not found, try next */ }
    }
    interpreterCache[key] = null;
    return null;
};

const LANGUAGE_RUNTIMES = {
    python: { ext: '.py', candidates: ['python', 'python3', 'py'], label: 'Python' },
    py: { ext: '.py', candidates: ['python', 'python3', 'py'], label: 'Python' },
    node: { ext: '.js', candidates: ['node'], label: 'Node.js' },
    javascript: { ext: '.js', candidates: ['node'], label: 'Node.js' },
    js: { ext: '.js', candidates: ['node'], label: 'Node.js' },
    bash: { ext: '.sh', candidates: ['bash'], label: 'Bash' },
    sh: { ext: '.sh', candidates: ['bash', 'sh'], label: 'Bash' },
    powershell: { ext: '.ps1', candidates: ['powershell', 'pwsh'], label: 'PowerShell' },
    ps1: { ext: '.ps1', candidates: ['powershell', 'pwsh'], label: 'PowerShell' },
};

router.post('/run', (req, res) => {
    const { command, language, cwd, chatId } = req.body;
    if (!command) return res.status(400).json({ error: 'Command is required' });
    
    const reqWithChatId = { ...req, headers: { ...req.headers, 'x-chat-id': chatId || req.headers['x-chat-id'] } };
    const actualCwd = cwd || getWorkspaceRoot(reqWithChatId);
    
    let execCommand = command;
    let tempFile = null;
    
    if (language) {
        const runtime = LANGUAGE_RUNTIMES[language.toLowerCase()];
        if (runtime) {
            const interpreter = resolveInterpreter(runtime.candidates);
            if (!interpreter) {
                return res.status(422).json({
                    error: `${runtime.label} is not installed`,
                    hint: `Could not find any of: ${runtime.candidates.join(', ')} on this machine. Install ${runtime.label} and make sure it is on your PATH.`
                });
            }
            tempFile = require('path').join(actualCwd, `temp_script_${Date.now()}${runtime.ext}`);
            require('fs').writeFileSync(tempFile, command);
            const interp = /powershell|pwsh/i.test(interpreter)
                ? `${interpreter} -NoProfile -ExecutionPolicy Bypass -File`
                : interpreter;
            // IMPORTANT: use forward slashes for the bash temp file path so Windows paths don't lose backslashes as escapes
            const safeTempFile = tempFile.replace(/\\/g, '/');
            execCommand = `${interp} "${safeTempFile}"`;
        }
    }
    
    const taskId = spawnBackgroundTask(execCommand, actualCwd, tempFile, null, 'script', chatId || req.headers['x-chat-id'] || 'default');
    res.json({ success: true, taskId });
});

// Alias so the frontend's DELETE /api/tasks/:id stops a task.
router.delete('/:id', (req, res) => {
    const result = killProcessById(req.params.id);
    if (!result.ok) return res.status(result.status || 500).json({ error: result.error });
    res.json({ success: true, message: 'Process stopped' });
});

// Helper to start a running task from the AI
const spawnBackgroundTask = (command, cwd, tempFileToClean = null, shellType = null, source = 'background', chatId = null) => {
    const { spawnShellCommand } = require('../shell');
    const taskId = 'task-' + Math.random().toString(36).substr(2, 6);
    
    const child = spawnShellCommand(command, cwd, shellType);
    
    const taskData = {
        id: taskId,
        process: child,
        command,
        cwd,
        startTime: new Date().toISOString(),
        status: 'running',
        output: [],
        source: source || 'background',
        chatId: chatId || null,
        pid: child.pid || null,
    };
    
    global.activeTasks.set(taskId, taskData);
    broadcastTaskEvent('task-started', {
        id: taskId,
        command,
        cwd,
        startTime: taskData.startTime,
        status: 'running',
        pid: child.pid || null,
        source: taskData.source,
        chatId: taskData.chatId,
        kind: 'task',
    });

    const handleOutput = (data) => {
        const text = data.toString();
        taskData.output.push(text);
        if (taskData.output.length > 500) { // Keep last 500 chunks
            taskData.output.shift();
        }
        broadcastTaskEvent('task-output', { id: taskId, output: text, chatId: taskData.chatId });
    };

    child.stdout.on('data', handleOutput);
    child.stderr.on('data', handleOutput);

    child.on('error', (err) => {
        handleOutput(`\n[Failed to start process] ${err.message}\n`);
        taskData.status = 'error';
        taskData.process = null;
        broadcastTaskEvent('task-stopped', { id: taskId, status: 'error', chatId: taskData.chatId });
        if (tempFileToClean && require('fs').existsSync(tempFileToClean)) {
            try { require('fs').unlinkSync(tempFileToClean); } catch (e) {}
        }
    });

    child.on('close', (code) => {
        taskData.status = `exited with code ${code}`;
        taskData.process = null; // Free memory
        broadcastTaskEvent('task-stopped', { id: taskId, status: taskData.status, chatId: taskData.chatId });
        if (tempFileToClean && require('fs').existsSync(tempFileToClean)) {
            try { require('fs').unlinkSync(tempFileToClean); } catch (e) {}
        }
        // Automatically delete after 5 minutes
        setTimeout(() => global.activeTasks.delete(taskId), 5 * 60 * 1000);
    });

    return taskId;
};

module.exports = router;
module.exports.router = router;
module.exports.spawnBackgroundTask = spawnBackgroundTask;
module.exports.listRunningProcesses = listRunningProcesses;
module.exports.killProcessById = killProcessById;
module.exports.killAllForChat = killAllForChat;
