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

router.post('/run', (req, res) => {
    const { command, language, cwd, chatId } = req.body;
    if (!command) return res.status(400).json({ error: 'Command is required' });
    
    const reqWithChatId = { ...req, headers: { ...req.headers, 'x-chat-id': chatId || req.headers['x-chat-id'] } };
    const actualCwd = cwd || getWorkspaceRoot(reqWithChatId);
    
    let execCommand = command;
    let tempFile = null;
    
    if (language) {
        const lang = language.toLowerCase();
        let ext = '';
        let interpreter = '';
        if (lang === 'python') { ext = '.py'; interpreter = 'python'; }
        else if (lang === 'node' || lang === 'javascript' || lang === 'js') { ext = '.js'; interpreter = 'node'; }
        else if (lang === 'bash' || lang === 'sh') { ext = '.sh'; interpreter = 'bash'; }
        else if (lang === 'powershell' || lang === 'ps1') { ext = '.ps1'; interpreter = 'powershell -ExecutionPolicy Bypass'; }
        
        if (ext && interpreter) {
            tempFile = require('path').join(actualCwd, `temp_script_${Date.now()}${ext}`);
            require('fs').writeFileSync(tempFile, command);
            execCommand = `${interpreter} "${tempFile}"`;
        }
    }
    
    const taskId = spawnBackgroundTask(execCommand, actualCwd, tempFile);
    res.json({ success: true, taskId });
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
