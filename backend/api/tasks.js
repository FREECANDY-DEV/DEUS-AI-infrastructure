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
    const tasks = Array.from(global.activeTasks.entries()).map(([id, t]) => ({
        id,
        command: t.command,
        cwd: t.cwd,
        startTime: t.startTime,
        status: t.status,
        outputLength: t.output.length
    }));
    res.json(tasks);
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
    const { id } = req.params;
    const task = global.activeTasks.get(id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    
    try {
        if (task.process && !task.process.killed) {
            task.process.kill('SIGTERM');
            // Force kill after 2 seconds if still alive
            setTimeout(() => {
                try { if (task.process && !task.process.killed) task.process.kill('SIGKILL'); } catch(e){}
            }, 2000);
        }
        task.status = 'killed';
        broadcastTaskEvent('task-stopped', { id, status: 'killed' });
        res.json({ success: true, message: 'Task killed' });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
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
            const interp = interpreter === 'powershell' || interpreter === 'pwsh'
                ? `${interpreter} -NoProfile -ExecutionPolicy Bypass -File`
                : interpreter;
            execCommand = `${interp} "${tempFile}"`;
        }
    }
    
    const taskId = spawnBackgroundTask(execCommand, actualCwd, tempFile);
    res.json({ success: true, taskId });
});

// Alias so the frontend's DELETE /api/tasks/:id stops a task.
router.delete('/:id', (req, res) => {
    const { id } = req.params;
    const task = global.activeTasks.get(id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    try {
        if (task.process && !task.process.killed) {
            task.process.kill('SIGTERM');
            setTimeout(() => {
                try { if (task.process && !task.process.killed) task.process.kill('SIGKILL'); } catch(e){}
            }, 2000);
        }
        task.status = 'killed';
        broadcastTaskEvent('task-stopped', { id, status: 'killed' });
        res.json({ success: true, message: 'Task killed' });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

// We need a helper to start a background task from the AI
const spawnBackgroundTask = (command, cwd, tempFileToClean = null, shellType = null) => {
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
        output: []
    };
    
    global.activeTasks.set(taskId, taskData);
    broadcastTaskEvent('task-started', {
        id: taskId, command, cwd, startTime: taskData.startTime, status: 'running'
    });

    const handleOutput = (data) => {
        const text = data.toString();
        taskData.output.push(text);
        if (taskData.output.length > 500) { // Keep last 500 chunks
            taskData.output.shift();
        }
        broadcastTaskEvent('task-output', { id: taskId, output: text });
    };

    child.stdout.on('data', handleOutput);
    child.stderr.on('data', handleOutput);

    child.on('error', (err) => {
        handleOutput(`\n[Failed to start process] ${err.message}\n`);
        taskData.status = 'error';
        taskData.process = null;
        broadcastTaskEvent('task-stopped', { id: taskId, status: 'error' });
        if (tempFileToClean && require('fs').existsSync(tempFileToClean)) {
            try { require('fs').unlinkSync(tempFileToClean); } catch (e) {}
        }
    });

    child.on('close', (code) => {
        taskData.status = `exited with code ${code}`;
        taskData.process = null; // Free memory
        broadcastTaskEvent('task-stopped', { id: taskId, status: taskData.status });
        if (tempFileToClean && require('fs').existsSync(tempFileToClean)) {
            try { require('fs').unlinkSync(tempFileToClean); } catch (e) {}
        }
        // Automatically delete after 5 minutes
        setTimeout(() => global.activeTasks.delete(taskId), 5 * 60 * 1000);
    });

    return taskId;
};

module.exports = {
    router,
    spawnBackgroundTask
};
