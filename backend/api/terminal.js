const os = require('os');
const path = require('path');
const fs = require('fs');
const pty = require('node-pty');
const { spawnSync, spawn } = require('child_process');
const { getWorkspaceRoot } = require('../utils');

const WIN_ROOT = process.env.SystemRoot || process.env.windir || 'C:\\Windows';

/** Resolve an executable to an absolute path via `where`, so node-pty never gets a bare name it can't find. */
const whichExe = (exe) => {
    try {
        const r = spawnSync('where', [exe], { encoding: 'utf8' });
        if (!r.error && r.status === 0) {
            const first = String(r.stdout || '').split(/\r?\n/).find(Boolean);
            if (first && fs.existsSync(first.trim())) return first.trim();
        }
    } catch (_) { /* ignore */ }
    return null;
};

/** Absolute path to a working PowerShell — prefer PowerShell 7 (pwsh), else Windows PowerShell. */
const resolvePowerShell = () => {
    const pwsh = whichExe('pwsh.exe');
    if (pwsh) return pwsh;
    const winPs = path.join(WIN_ROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    if (fs.existsSync(winPs)) return winPs;
    return whichExe('powershell.exe') || 'powershell.exe';
};

/** Map a requested shell kind to a concrete { shell, args } with absolute paths on Windows. */
const resolveShellSpec = (kind) => {
    if (os.platform() !== 'win32') {
        if (kind === 'bash') return { shell: whichExe('bash') || 'bash', args: [] };
        return { shell: process.env.SHELL || '/bin/bash', args: [] };
    }
    switch (kind) {
        case 'cmd': {
            const cmd = path.join(WIN_ROOT, 'System32', 'cmd.exe');
            return { shell: fs.existsSync(cmd) ? cmd : 'cmd.exe', args: [] };
        }
        case 'wsl': {
            const wsl = path.join(WIN_ROOT, 'System32', 'wsl.exe');
            return { shell: fs.existsSync(wsl) ? wsl : 'wsl.exe', args: [] };
        }
        case 'bash':
            return { shell: whichExe('bash.exe') || 'bash.exe', args: [] };
        default:
            return { shell: resolvePowerShell(), args: ['-NoLogo'] };
    }
};

const activeWebSockets = new Set();
const ptySessions = new Map(); // Global session store: paneId -> sessionObj

// How long a detached (no websocket) pty survives before being reaped.
// Long enough to survive a page refresh, short enough not to leak shells.
const DETACHED_GRACE_MS = 5 * 60 * 1000;

// paneId format: `${chatId}-${tabId}-${shell}` — chatId itself may contain dashes
// (e.g. "2026-07-22T10-52-44-021Z"), so parse from the END, never split('-')[0].
const chatIdFromPaneId = (paneId) => {
    const m = String(paneId || '').match(/^(.*)-(\d+)-([^-]+)$/);
    return m ? m[1] : String(paneId || '');
};

const scheduleReap = (paneId, session) => {
    clearTimeout(session.reapTimer);
    session.reapTimer = setTimeout(() => {
        if (session.ws) return; // Re-attached meanwhile
        try { if (session.ptyProcess) session.ptyProcess.kill(); } catch (_) {}
        ptySessions.delete(paneId);
    }, DETACHED_GRACE_MS);
};

module.exports = (app) => {
    app.ws('/api/terminal', (ws, req) => {
        activeWebSockets.add(ws);
        let requestedShell = req.query.shell;
        const paneId = req.query.paneId; // From frontend
        
        // Only the empty/unspecified default uses the python-venv-aware shell.
        // An explicit 'powershell' pick must open real PowerShell, so it is NOT remapped.
        if (!requestedShell || requestedShell.trim() === '' || requestedShell === 'null') {
            requestedShell = 'python_venv';
        }
        
        const workspaceRoot = getWorkspaceRoot(req);

        if (req.query.shell === 'openvpn') {
            const onVpnData = (data) => {
                try { ws.send(data); } catch(e) {}
            };
            if (global.vpnEmitter) {
                global.vpnEmitter.on('data', onVpnData);
            }
            ws.on('close', () => {
                if (global.vpnEmitter) global.vpnEmitter.off('data', onVpnData);
            });
            ws.on('message', () => {}); // Ignore input for VPN
            return;
        }

        // 1. Session Re-attachment
        if (paneId && ptySessions.has(paneId)) {
            const session = ptySessions.get(paneId);
            session.ws = ws; // Rebind the active websocket
            clearTimeout(session.reapTimer); // Cancel pending reap — pane is alive again
            
            // Replay backscroll buffer instantly
            if (session.buffer) {
                try { ws.send(session.buffer); } catch(e) {}
            }
            
            // Wire up event listeners for this new socket
            ws.on('message', (msg) => {
                try {
                    const parsed = JSON.parse(msg.toString());
                    if (parsed.type === 'input') {
                        try { if (session.ptyProcess) session.ptyProcess.write(parsed.data || ''); } catch(e) {}
                    } else if (parsed.type === 'resize') {
                        try { if (session.ptyProcess) session.ptyProcess.resize(parsed.cols || 80, parsed.rows || 24); } catch(e) {}
                    }
                } catch (e) {
                    try { if (session.ptyProcess) session.ptyProcess.write(msg.toString()); } catch(e) {}
                }
            });
            
            ws.on('close', () => {
                activeWebSockets.delete(ws);
                session.ws = null; // Detach; reap later if no re-attach
                scheduleReap(paneId, session);
            });

            return; // We successfully attached, abort new creation
        }

        // 2. New Session Creation
        // python_venv and any unknown kind fall through to PowerShell.
        const shellKind = ['cmd', 'wsl', 'bash'].includes(requestedShell) ? requestedShell : 'powershell';
        const { shell, args } = resolveShellSpec(shellKind);
        
        const session = {
            ptyProcess: null,
            buffer: '',
            ws: ws,
            startTime: new Date().toISOString(),
            cwd: workspaceRoot,
            reapTimer: null
        };
        if (paneId) ptySessions.set(paneId, session);

        function startPty() {
            try {
                const { getAugmentedEnv } = require('../shell');
                const ptyEnv = getAugmentedEnv ? getAugmentedEnv() : { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };
                session.ptyProcess = pty.spawn(shell, args, {
                    name: 'xterm-color',
                    cols: 80,
                    rows: 24,
                    cwd: workspaceRoot,
                    env: ptyEnv
                });

                session.ptyProcess.onData((data) => {
                    if (session.ws) {
                        try { session.ws.send(data); } catch(e) {}
                    }
                    session.buffer += data;
                    if (session.buffer.length > 50000) {
                        session.buffer = session.buffer.substring(session.buffer.length - 25000);
                    }
                });
            } catch (err) {
                console.error("PTY Spawn Error:", err);
                if (session.ws) session.ws.send(`\r\n\x1b[31m[Error] Failed to start terminal: ${err.message}\x1b[0m\r\n`);
                activeWebSockets.delete(ws);
                if (paneId) ptySessions.delete(paneId);
            }
        }

        // Dependency Checks
        if (requestedShell === 'python_venv') {
            // Default terminal: open PowerShell regardless. If Python is present, great;
            // if not, still give a working shell instead of a dead terminal.
            const pyCheck = spawnSync('python', ['--version']);
            if (pyCheck.error && session.ws) {
                try { session.ws.send('\r\n\x1b[33m[System] Python not found on PATH — opening PowerShell.\x1b[0m\r\n'); } catch (_) {}
            }
            startPty();
        } else if (requestedShell === 'wsl') {
            const wslCheck = spawnSync('wsl.exe', ['--status']);
            if (wslCheck.error) {
                if (session.ws) session.ws.send(JSON.stringify({
                    type: 'dependency_missing',
                    package: 'WSL (Windows Subsystem for Linux)',
                    command: "Start-Process wsl.exe -ArgumentList '--install' -Verb RunAs -Wait"
                }));
            } else {
                startPty();
            }
        } else {
            startPty();
        }

        ws.on('message', (msg) => {
            try {
                const msgStr = msg.toString();
                const parsed = JSON.parse(msgStr);
                
                if (parsed.type === 'install_dependency') {
                    const installerArgs = ['-NoProfile', '-Command', parsed.command];
                    const installProcess = spawn('powershell.exe', installerArgs);
                    
                    installProcess.stdout.on('data', (data) => { if (session.ws) session.ws.send(`\r\n\x1b[36m[Installer]\x1b[0m ${data.toString()}`); });
                    installProcess.stderr.on('data', (data) => { if (session.ws) session.ws.send(`\r\n\x1b[31m[Installer Error]\x1b[0m ${data.toString()}`); });
                    
                    installProcess.on('close', (code) => {
                        if (session.ws) session.ws.send(`\r\n\x1b[1;32m[System]\x1b[0m Installation finished (Code: ${code}).\r\nStarting shell...\r\n`);
                        startPty();
                    });
                    return;
                }
                
                if (parsed.type === 'kill') {
                    if (session.ptyProcess) {
                        try {
                            session.ptyProcess.kill();
                        } catch(e) {}
                    }
                    if (paneId) ptySessions.delete(paneId);
                    try { ws.close(); } catch(e) {}
                    return;
                }
                
                if (parsed.type === 'input') {
                    try { if (session.ptyProcess) session.ptyProcess.write(parsed.data || ''); } catch(e) {}
                } else if (parsed.type === 'resize') {
                    try { if (session.ptyProcess) session.ptyProcess.resize(parsed.cols || 80, parsed.rows || 24); } catch(e) {}
                }
            } catch (e) {
                try { if (session.ptyProcess) session.ptyProcess.write(msg.toString()); } catch(e) {}
            }
        });

        ws.on('close', () => {
            activeWebSockets.delete(ws);
            session.ws = null; // Detach; reap later if no re-attach
            if (paneId) scheduleReap(paneId, session);
            else { // No paneId means nothing can ever re-attach — kill immediately
                try { if (session.ptyProcess) session.ptyProcess.kill(); } catch (_) {}
            }
        });
    });
};

const getPtyTasks = (chatFilter = null) => {
    const list = [];
    if (!ptySessions) return list;
    for (const [paneId, session] of ptySessions.entries()) {
        if (!session || !session.ptyProcess) continue;
        if (!session.ws) continue; // Detached pane (closed/refreshed) — not a user-facing process
        const cId = chatIdFromPaneId(paneId);
        if (chatFilter && cId && cId !== 'default' && String(cId) !== String(chatFilter)) continue;

        const buf = session.buffer || '';
        let cmd = session.lastCommand || null;

        const lines = buf.trim().split(/\r?\n/);
        for (let i = lines.length - 1; i >= 0; i--) {
            const line = lines[i].trim();
            const cmdMatch = line.match(/(?:python|node|npm|flask|vite|yarn|pnpm|npx)\s+[^\r\n$]+/i);
            if (cmdMatch) {
                cmd = cmdMatch[0].replace(/[\r\n]/g, '').trim();
                break;
            }
        }

        // An idle shell prompt is not a "running process" — don't clutter the tasks panel with it.
        if (!cmd) continue;

        list.push({
            id: `pty-${paneId}`,
            command: cmd,
            cwd: session.cwd || '',
            startTime: session.startTime || new Date().toISOString(),
            status: 'running',
            pid: session.ptyProcess.pid || null,
            source: 'terminal',
            chatId: cId || null,
            output: buf,
            lastOutput: buf.substring(Math.max(0, buf.length - 2000)),
            kind: 'terminal'
        });
    }
    return list;
};

module.exports.activeWebSockets = activeWebSockets;
module.exports.ptySessions = ptySessions;
module.exports.getPtyTasks = getPtyTasks;
module.exports.chatIdFromPaneId = chatIdFromPaneId;
