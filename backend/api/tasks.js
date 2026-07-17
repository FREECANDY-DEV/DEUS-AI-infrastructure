const express = require('express');
const router = express.Router();

// Central store for background tasks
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

    return [...agents, ...tasks].sort((a, b) => String(b.startTime || '').localeCompare(String(a.startTime || '')));
}

function killProcessById(id) {
    if (String(id).startsWith('agent-')) {
        const toolId = String(id).slice('agent-'.length);
        try {
            const { stopTrackedTool, killCommandThoroughly } = require('../utils/cursor-shell-tracker');
            const child = global.activeToolProcesses && global.activeToolProcesses.get(toolId);
            // Cursor / synthetic tools — thorough kill (Start-Process orphans etc.)
            if (child && child.__deusSource === 'cursor-agent') {
                const result = stopTrackedTool(toolId);
                if (!result.ok) return { ok: false, status: 404, error: result.error };
                if (result.remaining && result.remaining.length) {
                    killCommandThoroughly(child.__deusCommand || '', null);
                }
                return { ok: true };
            }
            if (child) {
                // DEUS-spawned tool child: kill process tree + any matching leftovers
                const command = child.__deusCommand || '';
                const pid = child.pid;
                try {
                    if (process.platform === 'win32' && pid) {
                        const { execSync } = require('child_process');
                        try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore', windowsHide: true }); } catch (_) {}
                    } else if (typeof child.kill === 'function') {
                        child.kill('SIGKILL');
                    }
                } catch (_) {}
                if (command) killCommandThoroughly(command, pid);
                if (global.activeToolProcesses) global.activeToolProcesses.delete(toolId);
                broadcastTaskEvent('tool-stopped', { toolCallId: toolId, code: null, signal: 'SIGKILL', killedByUser: true, chatId: child.__deusChatId || null });
                broadcastTaskEvent('task-stopped', { id: `agent-${toolId}`, status: 'killed', chatId: child.__deusChatId || null });
                return { ok: true };
            }
            return { ok: false, status: 404, error: 'Agent process not found' };
        } catch (e) {
            return { ok: false, status: 500, error: e.message };
        }
    }

    const task = global.activeTasks.get(id);
    if (!task) return { ok: false, status: 404, error: 'Task not found' };
    try {
        const command = task.command || '';
        const pid = task.process && task.process.pid;
        if (process.platform === 'win32' && pid) {
            const { execSync } = require('child_process');
            try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore', windowsHide: true }); } catch (_) {}
        } else if (task.process && !task.process.killed) {
            try { task.process.kill('SIGKILL'); } catch (_) {}
        }
        try {
            const { killCommandThoroughly } = require('../utils/cursor-shell-tracker');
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

router.post('/kill-all', (req, res) => {
    const chatId = (req.query && req.query.chatId) || (req.body && req.body.chatId) || null;
    const procs = listRunningProcesses(chatId).filter(p => p.status === 'running');
    const results = procs.map(p => ({ id: p.id, ...killProcessById(p.id) }));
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
    const result = killProcessById(req.params.id);
    if (!result.ok) return res.status(result.status || 500).json({ error: result.error });
    res.json({ success: true, message: 'Process stopped' });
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
            execCommand = `${interp} "${tempFile}"`;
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

// We need a helper to start a background task from the AI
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
