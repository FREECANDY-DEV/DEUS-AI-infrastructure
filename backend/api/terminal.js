const os = require('os');
const pty = require('node-pty');
const { spawnSync, spawn } = require('child_process');
const { getWorkspaceRoot } = require('../utils');

const activeWebSockets = new Set();
const ptySessions = new Map(); // Global session store: paneId -> sessionObj

module.exports = (app) => {
    app.ws('/api/terminal', (ws, req) => {
        activeWebSockets.add(ws);
        let requestedShell = req.query.shell;
        const paneId = req.query.paneId; // From frontend
        
        // Treat undefined, empty, or powershell as python_venv to enforce workspace defaults
        if (!requestedShell || requestedShell.trim() === '' || requestedShell === 'null' || requestedShell === 'powershell') {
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
                session.ws = null; // Detach, do NOT kill
            });
            
            return; // We successfully attached, abort new creation
        }

        // 2. New Session Creation
        let shell = os.platform() === 'win32' ? 'powershell.exe' : 'bash';
        let args = [];
        
        if (requestedShell === 'cmd') {
            shell = 'cmd.exe';
            args = ['/k', 'if not exist .venv python -m venv .venv & .venv\\Scripts\\activate.bat & cls & echo Python Virtual Environment Activated.'];
        } else if (requestedShell === 'bash' || requestedShell === 'wsl') {
            shell = requestedShell === 'wsl' ? 'wsl.exe' : 'bash.exe';
            args = ['-c', "if [ ! -d '.venv' ]; then echo 'Creating Python Virtual Environment...'; python3 -m venv .venv; fi; source .venv/bin/activate; clear; echo -e '\\e[32mPython Virtual Environment Activated.\\e[0m'; exec bash"];
        } else {
            // Default to PowerShell
            shell = 'powershell.exe';
            args = ['-NoExit', '-Command', "if (-Not (Test-Path '.venv')) { Write-Host 'Creating Python Virtual Environment...'; python -m venv .venv } ; .\\.venv\\Scripts\\Activate.ps1; Clear-Host; Write-Host 'Python Virtual Environment Activated.' -ForegroundColor Green"];
        }
        
        const session = {
            ptyProcess: null,
            buffer: '',
            ws: ws
        };
        if (paneId) ptySessions.set(paneId, session);

        function startPty() {
            try {
                session.ptyProcess = pty.spawn(shell, args, {
                    name: 'xterm-color',
                    cols: 80,
                    rows: 24,
                    cwd: workspaceRoot,
                    env: process.env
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
            const pyCheck = spawnSync('python', ['--version']);
            if (pyCheck.error) {
                if (session.ws) session.ws.send(JSON.stringify({
                    type: 'dependency_missing',
                    package: 'Python',
                    command: 'winget install Python.Python.3.11 --accept-source-agreements --accept-package-agreements --silent'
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
            session.ws = null; // Detach, do NOT kill
            // Note: If you want to clean up totally dead sessions, you'd add a timeout here, 
            // but Tmux style means they live forever until manually killed.
        });
    });
};

module.exports.activeWebSockets = activeWebSockets;
