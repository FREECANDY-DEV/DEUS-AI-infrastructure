const { execSync } = require('child_process');

/**
 * Track Cursor SDK shell tool calls in the same process list used by
 * /api/tasks + RunningTasks UI. Cursor agents do not go through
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

    // python -c "while True: ..." — match a distinctive snippet of the inline script
    const dashC = trimmed.match(/(?:python(?:3)?|py)\s+(?:-u\s+)?-c\s+(["'])([\s\S]+?)\1/i)
        || trimmed.match(/(?:python(?:3)?|py)\s+(?:-u\s+)?-c\s+(\S+)/i);
    if (dashC) {
        const code = (dashC[2] || dashC[1] || '').replace(/\\n/g, ' ').trim();
        if (code.length >= 8) needles.add(code.slice(0, Math.min(48, code.length)));
    }

    // Never fall back to short/ambiguous tokens like "dir" — they match random OS processes
    return [...needles].filter((n) => String(n).length >= 4);
}

/** True if this looks like a server/watcher (used for "replace previous server" logic). */
function looksLikeLongRunningCommand(command) {
    const c = String(command || '');
    const lower = c.toLowerCase();
    if (!lower.trim()) return false;

    if (/\b(set-content|add-content|out-file|new-item|mkdir|copy-item|move-item|remove-item|pip\s+install|npm\s+i(?:nstall)?\b)\b/i.test(c)) {
        return false;
    }
    if (/^\s*(dir|ls|pwd|echo|type|cat|get-childitem|get-content)\b/i.test(c)) {
        return false;
    }

    if (/\b(uvicorn|gunicorn|flask\s+run|npm\s+start|npm\s+run\s+dev|yarn\s+dev|pnpm\s+dev|nodemon|vite|next\s+dev)\b/i.test(lower)) {
        return true;
    }
    if (/\bapp\.run\b|\.listen\s*\(|http\.server|while\s*true|time\.sleep\s*\(/i.test(lower)) {
        return true;
    }
    if (/\b(?:python(?:3)?|py)(?:\s+-u)?\s+[\w./\\-]+\.py\b/i.test(c)) {
        return true;
    }
    return false;
}

/**
 * Only explicit background should survive after the AI finishes the tool.
 * (is_background / Start-Process without -Wait / trailing & / nohup)
 */
function isExplicitBackground(command, args) {
    if (args && typeof args === 'object') {
        if (args.is_background === true || args.isBackground === true) return true;
        if (args.block_until_ms === 0 || args.blockUntilMs === 0) return true;
    }
    const c = String(command || '');
    if (/\bStart-Process\b/i.test(c) && !/-Wait\b/i.test(c)) return true;
    if (/\bnohup\b/i.test(c)) return true;
    if (/&\s*$/.test(c.trim())) return true;
    return false;
}

/** Kill earlier server-like agent tools in the same chat/cwd before starting a new one. */
function killPreviousSimilarServers({ chatId, cwd, command, exceptId }) {
    ensureMaps();
    if (!looksLikeLongRunningCommand(command)) return;
    const needles = new Set(commandNeedles(command).map((n) => String(n).toLowerCase()));
    for (const [toolId, child] of [...global.activeToolProcesses.entries()]) {
        if (toolId === exceptId) continue;
        if (child?.__deusKeepAlive) continue; // user-requested background tasks stay
        if (chatId && child?.__deusChatId != null && String(child.__deusChatId) !== String(chatId)) continue;
        if (cwd && child?.__deusCwd && String(child.__deusCwd) !== String(cwd)) continue;
        const otherNeedles = commandNeedles(child?.__deusCommand || '').map((n) => String(n).toLowerCase());
        const overlap = otherNeedles.some((n) => needles.has(n));
        if (!overlap && !looksLikeLongRunningCommand(child?.__deusCommand || '')) continue;
        try { stopTrackedTool(toolId); } catch (_) {
            try {
                killCommandThoroughly(child.__deusCommand || '', child.pid);
                global.activeToolProcesses.delete(toolId);
            } catch (__) {}
        }
    }
}

function findPidsForNeedle(needle) {
    if (!needle) return [];
    try {
        if (process.platform === 'win32') {
            const script =
                `$n='${escapePsLiteral(needle)}';` +
                `Get-CimInstance Win32_Process | Where-Object { ` +
                `$_.CommandLine -and ($_.CommandLine -like ('*'+$n+'*')) -and ` +
                `$_.Name -notmatch '^(powershell|pwsh|cmd|conhost|msedge|msedgewebview2|chrome|firefox|code|cursor)\\.exe$' ` +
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

function makeSyntheticChild({ callId, command, cwd, chatId, pid, keepAlive }) {
    const child = {
        pid: pid || null,
        killed: false,
        __deusCommand: command || '(cursor shell)',
        __deusCwd: cwd || '',
        __deusChatId: chatId || null,
        __deusStartTime: new Date().toISOString(),
        __deusSource: 'cursor-agent',
        __deusCursorCallId: callId,
        __deusKeepAlive: !!keepAlive,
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
    const keepAlive = isExplicitBackground(command, args);

    // Never revive a tool the user already stopped (Cursor can echo late "running")
    if (global.deusUserStoppedToolIds.has(id)) {
        return null;
    }

    if (global.activeToolProcesses.has(id)) {
        const prev = global.activeToolProcesses.get(id);
        prev.__deusCommand = command;
        prev.__deusKeepAlive = keepAlive;
        prev.killed = false;
        if (!prev.pid) {
            const found = findPidsMatchingCommand(command);
            if (found[0]) prev.pid = found[0];
        }
        return id;
    }

    // New server run replaces previous leftover servers from this chat (avoids 6× Flask)
    if (!keepAlive && looksLikeLongRunningCommand(command)) {
        killPreviousSimilarServers({ chatId, cwd: workDir, command, exceptId: id });
    }

    const found = keepAlive ? findPidsMatchingCommand(command) : [];
    const pid = found.find(isPidAlive) || found[0] || null;
    const child = makeSyntheticChild({
        callId: id,
        command,
        cwd: workDir,
        chatId,
        pid,
        keepAlive,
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
 * When a Cursor shell tool finishes: kill the OS process and drop from the UI,
 * unless it was explicitly started as background (is_background / Start-Process).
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

    const keepAlive = !!child.__deusKeepAlive && !forceRemove;

    if (keepAlive) {
        // Explicit background — keep tracking if still alive
        let pids = [];
        if (child.pid && isPidAlive(child.pid)) pids.push(child.pid);
        for (const p of findPidsMatchingCommand(child.__deusCommand || '').filter(isPidAlive)) {
            if (!pids.includes(p)) pids.push(p);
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

    // Default: AI finished with this tool → close the process, don't leave it open
    try {
        killCommandThoroughly(child.__deusCommand || '', child.pid);
    } catch (_) {}
    if (typeof child.kill === 'function' && !child.killed) {
        try { child.killed = true; } catch (_) {}
    }

    global.activeToolProcesses.delete(id);
    broadcast('tool-stopped', {
        toolCallId: id,
        code: null,
        signal: keepAlive ? null : 'SIGTERM',
        chatId: child.__deusChatId,
    });
    broadcast('task-stopped', {
        id: `agent-${id}`,
        status: child.killed ? 'killed' : 'exited',
        chatId: child.__deusChatId,
    });
}

/**
 * After an AI turn ends: close every agent shell that wasn't explicitly backgrounded.
 */
function cleanupFinishedAgentProcesses(chatId = null) {
    ensureMaps();
    let n = 0;
    for (const [toolId, child] of [...global.activeToolProcesses.entries()]) {
        if (!child) {
            global.activeToolProcesses.delete(toolId);
            n++;
            continue;
        }
        if (chatId != null && child.__deusChatId != null && String(child.__deusChatId) !== String(chatId)) {
            continue;
        }
        if (child.__deusKeepAlive) continue;
        try {
            stopTrackedTool(toolId);
        } catch (_) {
            try {
                killCommandThoroughly(child.__deusCommand || '', child.pid);
            } catch (__) {}
            global.activeToolProcesses.delete(toolId);
            broadcast('task-stopped', { id: `agent-${toolId}`, status: 'exited', chatId: child.__deusChatId });
        }
        n++;
    }
    try { pruneStaleAgentTools(); } catch (_) {}
    return n;
}

/** Drop ghost agent entries; kill leftover OS processes that are not explicit background. */
function pruneStaleAgentTools() {
    ensureMaps();
    const byPid = new Map(); // pid -> preferred toolId
    const toRemove = [];

    for (const [toolId, child] of global.activeToolProcesses.entries()) {
        if (!child) {
            toRemove.push(toolId);
            continue;
        }
        const cmd = child.__deusCommand || '';
        const pidAlive = child.pid && isPidAlive(child.pid);
        const keepAlive = !!child.__deusKeepAlive;
        const long = looksLikeLongRunningCommand(cmd);

        // Non-background short tools must not linger in the UI (or as OS orphans)
        if (!keepAlive && !long) {
            toRemove.push(toolId);
            continue;
        }

        if (child.pid && !pidAlive) {
            if (keepAlive) {
                const found = findPidsMatchingCommand(cmd).filter(isPidAlive);
                const free = found.find((p) => {
                    for (const [oid, o] of global.activeToolProcesses.entries()) {
                        if (oid !== toolId && o && Number(o.pid) === Number(p)) return false;
                    }
                    return true;
                });
                if (free) {
                    child.pid = free;
                } else {
                    toRemove.push(toolId);
                    continue;
                }
            } else {
                toRemove.push(toolId);
                continue;
            }
        }

        if (child.pid) {
            const prev = byPid.get(Number(child.pid));
            if (prev) {
                const prevChild = global.activeToolProcesses.get(prev);
                const prevT = Date.parse(prevChild?.__deusStartTime || 0) || 0;
                const curT = Date.parse(child.__deusStartTime || 0) || 0;
                if (curT >= prevT) {
                    toRemove.push(prev);
                    byPid.set(Number(child.pid), toolId);
                } else {
                    toRemove.push(toolId);
                }
            } else {
                byPid.set(Number(child.pid), toolId);
            }
        }
    }

    for (const toolId of [...new Set(toRemove)]) {
        const child = global.activeToolProcesses.get(toolId);
        if (!child) {
            global.activeToolProcesses.delete(toolId);
            continue;
        }
        // Close the process if it was left open without an explicit keep-alive
        if (!child.__deusKeepAlive) {
            try {
                killCommandThoroughly(child.__deusCommand || '', child.pid);
            } catch (_) {}
        }
        global.activeToolProcesses.delete(toolId);
        broadcast('tool-stopped', {
            toolCallId: toolId,
            code: null,
            signal: null,
            chatId: child.__deusChatId,
            pruned: true,
        });
        broadcast('task-stopped', {
            id: `agent-${toolId}`,
            status: 'exited',
            chatId: child.__deusChatId,
            pruned: true,
        });
    }
    return toRemove.length;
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
            // Do NOT re-register on completed — that was resurrecting finished tools
            completeCursorShellTool(callId, {
                forceRemove: status === 'cancelled' || status === 'error'
                    || global.deusUserStoppedToolIds?.has(String(callId)),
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
    cleanupFinishedAgentProcesses,
    handleCursorStreamEvent,
    findPidsMatchingCommand,
    killCommandThoroughly,
    stopTrackedTool,
    pruneStaleAgentTools,
    looksLikeLongRunningCommand,
    isExplicitBackground,
};
