const { execSync } = require('child_process');

/**
 * Track Cursor SDK shell tool calls in the same process list used by
 * /api/tasks + ChatProcessManager. Cursor agents do not go through
 * DEUS run_terminal_command, so without this the UI stays empty.
 *
 * Important: agents often use `Start-Process python ...` which detaches the
 * real workload. Stop must kill by command fingerprint (e.g. hello_world.py),
 * not only the wrapper PID shown in the UI.
 */

function broadcast(eventType, payload) {
    if (global.broadcastTaskWebSocket) {
        global.broadcastTaskWebSocket(eventType, payload);
    }
}

function ensureMaps() {
    if (!global.activeToolProcesses) global.activeToolProcesses = new Map();
    // callIds the user explicitly stopped — do not auto-revive via keepIfAlive
    if (!global.deusUserStoppedToolIds) global.deusUserStoppedToolIds = new Set();
}

function extractCommand(args) {
    if (args == null) return '';
    let a = args;
    if (typeof a === 'string') {
        try { a = JSON.parse(a); } catch (_) { return a.trim(); }
    }
    if (typeof a !== 'object') return String(a);
    return (
        a.command ||
        a.CommandLine ||
        a.cmd ||
        a.script ||
        (a.args && (a.args.command || a.args.CommandLine)) ||
        ''
    );
}

function extractWorkingDirectory(args, fallbackCwd) {
    if (!args || typeof args !== 'object') return fallbackCwd || '';
    return args.workingDirectory || args.cwd || args.working_directory || fallbackCwd || '';
}

function isShellToolName(name) {
    const n = String(name || '').toLowerCase();
    if (!n) return false;
    return (
        n === 'shell' ||
        n === 'bash' ||
        n === 'run_terminal_command' ||
        n === 'run_command' ||
        n.includes('shell')
    );
}

function escapePsLiteral(s) {
    return String(s || '').replace(/'/g, "''");
}

/** Distinctive fragments used to find detached Start-Process children. */
function commandNeedles(command) {
    const trimmed = String(command || '').trim();
    if (!trimmed) return [];
    const needles = new Set();

    const fileRe = /([^\s"'\\/]+\.(?:py|ps1|js|mjs|cjs|ts|sh|bat|cmd))\b/gi;
    let m;
    while ((m = fileRe.exec(trimmed))) needles.add(m[1]);

    // Start-Process -FilePath "python" -ArgumentList "...","hello_world.py"
    const argList = trimmed.match(/-ArgumentList\s+(.+?)(?:\s+-|$)/i);
    if (argList) {
        const parts = argList[1].match(/[^\s"',]+/g) || [];
        for (const p of parts) {
            if (/\.(py|ps1|js|mjs|sh|bat|cmd)$/i.test(p)) needles.add(p.replace(/^.*[/\\]/, ''));
        }
    }

    if (!needles.size) {
        // fallback: last meaningful token
        const tok = trimmed.split(/\s+/).filter(Boolean).pop();
        if (tok && tok.length > 3) needles.add(tok.replace(/["']/g, ''));
    }

    return [...needles];
}

function findPidsForNeedle(needle) {
    if (!needle) return [];
    try {
        if (process.platform === 'win32') {
            const script =
                `$n='${escapePsLiteral(needle)}';` +
                `Get-CimInstance Win32_Process | Where-Object { ` +
                `$_.CommandLine -and ($_.CommandLine -like ('*'+$n+'*')) -and ` +
                `$_.Name -notmatch '^(powershell|pwsh|cmd|conhost)\\.exe$' ` +
                `} | Select-Object -ExpandProperty ProcessId`;
            const out = execSync(
                'powershell -NoProfile -ExecutionPolicy Bypass -Command ' + JSON.stringify(script),
                { encoding: 'utf8', timeout: 6000, windowsHide: true }
            );
            return out.split(/\r?\n/).map(s => parseInt(s.trim(), 10)).filter(n => Number.isFinite(n) && n > 0);
        }
        const out = execSync(`pgrep -f ${JSON.stringify(needle)} || true`, {
            encoding: 'utf8',
            timeout: 4000,
            shell: '/bin/bash',
        });
        return out.split(/\r?\n/).map(s => parseInt(s.trim(), 10)).filter(n => Number.isFinite(n) && n > 0);
    } catch (_) {
        return [];
    }
}

function findPidsMatchingCommand(command) {
    const needles = commandNeedles(command);
    if (!needles.length && command) needles.push(String(command).slice(-48));
    const pids = new Set();
    for (const n of needles) {
        for (const p of findPidsForNeedle(n)) pids.add(p);
    }
    return [...pids];
}

function isPidAlive(pid) {
    if (!pid) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (_) {
        return false;
    }
}

function killPidTree(pid) {
    if (!pid) return;
    try {
        if (process.platform === 'win32') {
            try {
                execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore', windowsHide: true });
            } catch (_) {
                try { process.kill(pid, 'SIGKILL'); } catch (__) {}
            }
        } else {
            try { process.kill(-pid, 'SIGKILL'); } catch (_) {
                try { process.kill(pid, 'SIGKILL'); } catch (__) {}
            }
        }
    } catch (_) {}
}

/** Kill wrapper PID + every OS process matching the command fingerprint. */
function killCommandThoroughly(command, primaryPid = null) {
    const targets = new Set();
    if (primaryPid) targets.add(Number(primaryPid));
    for (const p of findPidsMatchingCommand(command)) targets.add(p);

    for (const p of targets) killPidTree(p);

    // Second sweep — Start-Process children can appear slightly later / survive first pass
    const survivors = findPidsMatchingCommand(command);
    for (const p of survivors) killPidTree(p);

    return {
        attempted: [...targets],
        remaining: findPidsMatchingCommand(command).filter(isPidAlive),
    };
}

function makeSyntheticChild({ callId, command, cwd, chatId, pid }) {
    const child = {
        pid: pid || null,
        killed: false,
        __deusCommand: command || '(cursor shell)',
        __deusCwd: cwd || '',
        __deusChatId: chatId || null,
        __deusStartTime: new Date().toISOString(),
        __deusSource: 'cursor-agent',
        __deusCursorCallId: callId,
        kill() {
            this.killed = true;
            ensureMaps();
            global.deusUserStoppedToolIds.add(String(callId));
            const result = killCommandThoroughly(this.__deusCommand, this.pid);
            this.pid = null;
            return result;
        },
    };
    return child;
}

function registerCursorShellTool({ callId, name, args, chatId, cwd }) {
    if (!isShellToolName(name)) return null;
    ensureMaps();
    const id = String(callId || `cursor-${Date.now()}`);
    const command = extractCommand(args) || `(${name})`;
    const workDir = extractWorkingDirectory(args, cwd);

    // New agent start after user stop — clear suppression for this id
    global.deusUserStoppedToolIds.delete(id);

    if (global.activeToolProcesses.has(id)) {
        const prev = global.activeToolProcesses.get(id);
        prev.__deusCommand = command;
        prev.killed = false;
        if (!prev.pid) {
            const found = findPidsMatchingCommand(command);
            if (found[0]) prev.pid = found[0];
        }
        return id;
    }

    const found = findPidsMatchingCommand(command);
    // Prefer python/node over incidental matches: pick first alive
    const pid = found.find(isPidAlive) || found[0] || null;
    const child = makeSyntheticChild({
        callId: id,
        command,
        cwd: workDir,
        chatId,
        pid,
    });
    global.activeToolProcesses.set(id, child);

    setTimeout(() => {
        const cur = global.activeToolProcesses.get(id);
        if (!cur || cur.killed) return;
        const later = findPidsMatchingCommand(command).filter(isPidAlive);
        if (later[0] && later[0] !== cur.pid) {
            cur.pid = later[0];
            broadcast('task-started', {
                id: `agent-${id}`,
                toolCallId: id,
                pid: cur.pid,
                command: cur.__deusCommand,
                cwd: cur.__deusCwd,
                startTime: cur.__deusStartTime,
                status: 'running',
                source: 'agent',
                kind: 'agent',
                chatId: cur.__deusChatId,
            });
        }
    }, 1200);

    broadcast('tool-started', {
        toolCallId: id,
        pid: child.pid,
        command: child.__deusCommand,
        cwd: child.__deusCwd,
        startTime: child.__deusStartTime,
        chatId,
    });
    broadcast('task-started', {
        id: `agent-${id}`,
        toolCallId: id,
        pid: child.pid,
        command: child.__deusCommand,
        cwd: child.__deusCwd,
        startTime: child.__deusStartTime,
        status: 'running',
        source: 'agent',
        kind: 'agent',
        chatId,
    });
    return id;
}

/**
 * When a Cursor shell tool finishes: keep tracking if the OS process is still
 * alive (backgrounded infinite servers), unless the user already stopped it.
 */
function completeCursorShellTool(callId, { forceRemove = false } = {}) {
    ensureMaps();
    const id = String(callId || '');
    if (!id) return;
    const child = global.activeToolProcesses.get(id);
    if (!child) return;

    if (global.deusUserStoppedToolIds.has(id) || child.killed) {
        forceRemove = true;
    }

    if (!forceRemove) {
        let pids = findPidsMatchingCommand(child.__deusCommand).filter(isPidAlive);
        if (child.pid && isPidAlive(child.pid) && !pids.includes(child.pid)) {
            pids = [child.pid, ...pids];
        }
        if (pids.length) {
            child.pid = pids[0];
            broadcast('task-started', {
                id: `agent-${id}`,
                toolCallId: id,
                pid: child.pid,
                command: child.__deusCommand,
                cwd: child.__deusCwd,
                startTime: child.__deusStartTime,
                status: 'running',
                source: 'agent',
                kind: 'agent',
                chatId: child.__deusChatId,
            });
            return;
        }
    }

    global.activeToolProcesses.delete(id);
    broadcast('tool-stopped', {
        toolCallId: id,
        code: null,
        signal: null,
        chatId: child.__deusChatId,
    });
    broadcast('task-stopped', {
        id: `agent-${id}`,
        status: child.killed ? 'killed' : 'exited',
        chatId: child.__deusChatId,
    });
}

/** User-facing stop: kill tree + fingerprint matches, remove from list, stay stopped. */
function stopTrackedTool(toolId) {
    ensureMaps();
    const id = String(toolId || '');
    const child = global.activeToolProcesses.get(id);
    if (!child) {
        return { ok: false, error: 'Agent process not found' };
    }

    global.deusUserStoppedToolIds.add(id);
    child.killed = true;

    let killResult = { attempted: [], remaining: [] };
    if (typeof child.kill === 'function') {
        killResult = child.kill() || killResult;
    } else {
        killResult = killCommandThoroughly(child.__deusCommand || '', child.pid);
    }

    // Extra sweep for stubborn detached python loops
    killCommandThoroughly(child.__deusCommand || '', null);

    global.activeToolProcesses.delete(id);
    broadcast('tool-stopped', {
        toolCallId: id,
        code: null,
        signal: 'SIGKILL',
        killedByUser: true,
        chatId: child.__deusChatId || null,
    });
    broadcast('task-stopped', {
        id: `agent-${id}`,
        status: 'killed',
        chatId: child.__deusChatId || null,
    });

    return {
        ok: true,
        remaining: killResult.remaining || findPidsMatchingCommand(child.__deusCommand).filter(isPidAlive),
    };
}

function handleCursorStreamEvent(event, { chatId, cwd } = {}) {
    if (!event || typeof event !== 'object') return;

    if (event.type === 'tool_call') {
        const name = event.name || event.toolName || '';
        const callId = event.call_id || event.callId || event.id;
        const status = String(event.status || '').toLowerCase();
        if (!isShellToolName(name)) return;

        if (status === 'running' || status === 'in_progress' || status === '') {
            // If user stopped this id, ignore late "running" echoes unless it's a fresh start
            // (fresh starts reuse new call ids from Cursor)
            registerCursorShellTool({
                callId,
                name,
                args: event.args,
                chatId,
                cwd,
            });
        } else if (status === 'completed' || status === 'error' || status === 'cancelled') {
            if (event.args && !global.deusUserStoppedToolIds?.has(String(callId))) {
                registerCursorShellTool({ callId, name, args: event.args, chatId, cwd });
            }
            completeCursorShellTool(callId, {
                forceRemove: status === 'cancelled' || global.deusUserStoppedToolIds?.has(String(callId)),
            });
        }
        return;
    }

    if (event.type === 'assistant' && event.message?.content) {
        for (const block of event.message.content) {
            if (block?.type === 'tool_use' && isShellToolName(block.name)) {
                registerCursorShellTool({
                    callId: block.id || block.call_id,
                    name: block.name,
                    args: block.input || block.args,
                    chatId,
                    cwd,
                });
            }
        }
    }
}

module.exports = {
    isShellToolName,
    extractCommand,
    registerCursorShellTool,
    completeCursorShellTool,
    handleCursorStreamEvent,
    findPidsMatchingCommand,
    killCommandThoroughly,
    stopTrackedTool,
};
