const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const multer = require('multer');
const EventEmitter = require('events');
const { ensureOpenVpn, findOpenVpnBinary, isWindowsAdmin } = require('../utils/openvpn');
const { ensureNmap, findNmapBinary } = require('../utils/nmap');
const os = require('os');

if (!global.vpnEmitter) global.vpnEmitter = new EventEmitter();


// Safe file storage
const dataDir = path.join(__dirname, '../data');
const projectsDir = path.join(dataDir, 'projects');
const ovpnDir = path.resolve(dataDir, 'ovpn');
const imagesDir = path.resolve(dataDir, 'images');
const foldersFile = path.resolve(dataDir, 'bounty_folders.json');

if (!fs.existsSync(ovpnDir)) fs.mkdirSync(ovpnDir, { recursive: true });
if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });

// Multer for OVPN upload
const ovpnStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        const wsId = req.query.wsId;
        if (wsId) {
            const wsDir = path.join(projectsDir, wsId, 'vpn configuration files');
            if (!fs.existsSync(wsDir)) fs.mkdirSync(wsDir, { recursive: true });
            return cb(null, wsDir);
        }
        cb(null, ovpnDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        if (ext !== '.ovpn') {
            return cb(new Error('Only .ovpn files are allowed'));
        }
        const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '');
        cb(null, `${cleanName}_${Date.now()}${ext}`);
    }
});
const uploadOvpn = multer({ storage: ovpnStorage });

// Multer for Image upload
const imageStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, imagesDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '');
        cb(null, `${cleanName}_${Date.now()}${ext}`);
    }
});
const uploadImage = multer({ storage: imageStorage });

let activeVpnProcess = null;
let activeVpnFile = null;
let activeVpnIp = null;
let vpnGateway = null;
let vpnRouteFailed = false;
let vpnLogs = [];
let vpnLogWatchTimer = null;
let vpnElevatedMeta = null; // { logPath, exitPath, pidPath, pid }
let vpnTunnelUp = false;

const LAB_ROUTE_NETWORKS = [
    ['10.0.0.0', '255.0.0.0'],
    ['10.10.0.0', '255.255.0.0'],
    ['10.113.0.0', '255.255.0.0'],
    ['172.16.0.0', '255.240.0.0'],
];

function guessVpnGateway(vpnIp) {
    if (!vpnIp) return null;
    const parts = vpnIp.split('.').map(Number);
    if (parts.length !== 4) return null;
    return `${parts[0]}.${parts[1]}.${parts[2]}.1`;
}

function tryFixVpnRoutes(vpnIp) {
    if (process.platform !== 'win32' || !vpnIp) return [];
    const gateway = vpnGateway || guessVpnGateway(vpnIp);
    if (!gateway) return [];
    const results = [];
    for (const [network, mask] of LAB_ROUTE_NETWORKS) {
        try {
            const result = spawnSync('route', ['add', network, 'mask', mask, gateway], {
                encoding: 'utf8',
                windowsHide: true,
                timeout: 8000,
            });
            const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
            const ok = result.status === 0 || /already exists/i.test(output);
            results.push({ network, mask, gateway, ok, output });
            if (ok) {
                vpnLogs.push(`[System] Route added: ${network}/${mask} via ${gateway}`);
            }
        } catch (err) {
            results.push({ network, mask, gateway, ok: false, output: err.message });
        }
    }
    return results;
}

function testTargetReachability(targetIp) {
    const isWin = process.platform === 'win32';
    const pingArgs = isWin ? ['-n', '2', '-w', '1500', targetIp] : ['-c', '2', '-W', '2', targetIp];
    const ping = spawnSync('ping', pingArgs, { encoding: 'utf8', timeout: 12000, windowsHide: true });

    let tcp = null;
    if (isWin) {
        const psCmd = `$r = Test-NetConnection -ComputerName ${targetIp} -Port 80 -WarningAction SilentlyContinue; Write-Output ($r.TcpTestSucceeded)`;
        tcp = spawnSync('powershell.exe', ['-NoProfile', '-Command', psCmd], {
            encoding: 'utf8',
            timeout: 15000,
            windowsHide: true,
        });
    }

    const pingOut = `${ping.stdout || ''}${ping.stderr || ''}`.trim();
    const pingOk = ping.status === 0 && !/100% loss|100% packet loss|timed out/i.test(pingOut);
    const tcpOk = tcp ? /True/i.test(`${tcp.stdout || ''}`) : null;

    return {
        pingOk,
        tcpOk,
        pingOutput: pingOut.slice(-600),
        tcpOutput: tcp ? `${tcp.stdout || ''}${tcp.stderr || ''}`.trim().slice(-400) : null,
    };
}

// Helper to load/save workspaces
const loadWorkspaces = () => {
    const workspaces = [];
    try {
        if (!fs.existsSync(projectsDir)) fs.mkdirSync(projectsDir, { recursive: true });
        const dirents = fs.readdirSync(projectsDir, { withFileTypes: true });
        for (let d of dirents) {
            if (d.isDirectory()) {
                const metaPath = path.join(projectsDir, d.name, 'metadata.json');
                if (fs.existsSync(metaPath)) {
                    try {
                        workspaces.push(JSON.parse(fs.readFileSync(metaPath, 'utf8')));
                    } catch(e) {}
                }
            }
        }
    } catch(e) {}
    return workspaces;
};

const saveWorkspaces = (workspaces) => {
    for (const ws of workspaces) {
        const wsDir = path.join(projectsDir, ws.id);
        if (!fs.existsSync(wsDir)) fs.mkdirSync(wsDir, { recursive: true });
        const codeDir = path.join(wsDir, 'code');
        if (!fs.existsSync(codeDir)) fs.mkdirSync(codeDir, { recursive: true });
        fs.writeFileSync(path.join(wsDir, 'metadata.json'), JSON.stringify(ws, null, 2), 'utf8');
    }
};

const examplesDir = path.join(dataDir, 'examples');

const seedExampleWorkspaces = () => {
    try {
        if (!fs.existsSync(examplesDir)) return;
        if (!fs.existsSync(projectsDir)) fs.mkdirSync(projectsDir, { recursive: true });
        const dirents = fs.readdirSync(examplesDir, { withFileTypes: true });
        for (const dirent of dirents) {
            if (!dirent.isDirectory()) continue;
            const metaPath = path.join(examplesDir, dirent.name, 'metadata.json');
            if (!fs.existsSync(metaPath)) continue;
            try {
                const ws = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
                if (!ws?.id) continue;
                const targetPath = path.join(projectsDir, ws.id, 'metadata.json');
                if (!fs.existsSync(targetPath)) {
                    saveWorkspaces([ws]);
                }
            } catch (e) { /* skip invalid example */ }
        }
    } catch (e) { /* no examples directory */ }
};

seedExampleWorkspaces();

const loadFolders = () => {
    if (!fs.existsSync(foldersFile)) return [];
    try {
        return JSON.parse(fs.readFileSync(foldersFile, 'utf8'));
    } catch(e) {
        return [];
    }
};

const saveFolders = (folders) => {
    fs.writeFileSync(foldersFile, JSON.stringify(folders, null, 2), 'utf8');
};

// Endpoints
router.get('/workspaces', (req, res) => {
    res.json({ workspaces: loadWorkspaces(), folders: loadFolders() });
});

router.post('/workspaces', (req, res) => {
    const workspaces = loadWorkspaces();
    const newWs = {
        id: 'ws_' + Date.now(),
        type: req.body.type || 'custom',
        name: req.body.name || 'Unnamed',
        description: req.body.description || '',
        imageFile: req.body.imageFile || '',
        folderId: req.body.folderId || null,
        targets: []
    };
    workspaces.push(newWs);
    saveWorkspaces(workspaces);
    res.json({ success: true, workspace: newWs });
});

router.put('/workspaces/:id', (req, res) => {
    const workspaces = loadWorkspaces();
    const index = workspaces.findIndex(w => w.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Not found' });
    
    workspaces[index] = { ...workspaces[index], ...req.body };
    saveWorkspaces(workspaces);
    res.json({ success: true, workspace: workspaces[index] });
});

router.delete('/workspaces/:id', (req, res) => {
    let workspaces = loadWorkspaces();
    workspaces = workspaces.filter(w => w.id !== req.params.id);
    saveWorkspaces(workspaces);
    try { fs.rmSync(path.join(projectsDir, req.params.id), { recursive: true, force: true }); } catch(e){}
    res.json({ success: true });
});

// Folders Endpoints
router.post('/folders', (req, res) => {
    const folders = loadFolders();
    const newFolder = {
        id: 'fld_' + Date.now(),
        name: req.body.name || 'New Folder'
    };
    folders.push(newFolder);
    saveFolders(folders);
    res.json({ success: true, folder: newFolder });
});

router.delete('/folders/:id', (req, res) => {
    let folders = loadFolders();
    folders = folders.filter(f => f.id !== req.params.id);
    saveFolders(folders);
    
    // Unassign workspaces from this folder
    const workspaces = loadWorkspaces();
    let modified = false;
    workspaces.forEach(w => {
        if (w.folderId === req.params.id) {
            w.folderId = null;
            modified = true;
        }
    });
    if (modified) saveWorkspaces(workspaces);
    
    res.json({ success: true });
});


// Targets API
router.post('/workspaces/:wsId/targets', (req, res) => {
    const workspaces = loadWorkspaces();
    const index = workspaces.findIndex(w => w.id === req.params.wsId);
    if (index === -1) return res.status(404).json({ error: 'Workspace not found' });
    
    const newTarget = {
        id: req.body.id || `target_${Date.now()}`,
        name: req.body.name || 'New Target',
        roomName: req.body.roomName || '',
        machineName: req.body.machineName || '',
        description: req.body.description || '',
        targetIp: req.body.targetIp || '',
        ovpnFile: req.body.ovpnFile || '',
        imageFile: req.body.imageFile || '',
        notes: req.body.notes || '',
        checklist: req.body.checklist || []
    };
    
    workspaces[index].targets = workspaces[index].targets || [];
    workspaces[index].targets.push(newTarget);
    saveWorkspaces(workspaces);
    res.json({ success: true, target: newTarget });
});

router.put('/workspaces/:wsId/targets/:targetId', (req, res) => {
    const workspaces = loadWorkspaces();
    const index = workspaces.findIndex(w => w.id === req.params.wsId);
    if (index === -1) return res.status(404).json({ error: 'Workspace not found' });
    
    const targetIndex = (workspaces[index].targets || []).findIndex(t => t.id === req.params.targetId);
    if (targetIndex === -1) return res.status(404).json({ error: 'Target not found' });
    
    const t = workspaces[index].targets[targetIndex];
    workspaces[index].targets[targetIndex] = {
        ...t,
        name: req.body.name || t.name,
        roomName: req.body.roomName !== undefined ? req.body.roomName : t.roomName,
        machineName: req.body.machineName !== undefined ? req.body.machineName : t.machineName,
        description: req.body.description !== undefined ? req.body.description : t.description,
        targetIp: req.body.targetIp !== undefined ? req.body.targetIp : t.targetIp,
        ovpnFile: req.body.ovpnFile !== undefined ? req.body.ovpnFile : t.ovpnFile,
        imageFile: req.body.imageFile !== undefined ? req.body.imageFile : t.imageFile,
        notes: req.body.notes !== undefined ? req.body.notes : t.notes,
        checklist: req.body.checklist !== undefined ? req.body.checklist : t.checklist
    };
    saveWorkspaces(workspaces);
    res.json({ success: true, target: workspaces[index].targets[targetIndex] });
});

router.delete('/workspaces/:wsId/targets/:targetId', (req, res) => {
    const workspaces = loadWorkspaces();
    const index = workspaces.findIndex(w => w.id === req.params.wsId);
    if (index === -1) return res.status(404).json({ error: 'Workspace not found' });
    
    workspaces[index].targets = (workspaces[index].targets || []).filter(t => t.id !== req.params.targetId);
    saveWorkspaces(workspaces);
    res.json({ success: true });
});

router.post('/upload-ovpn', uploadOvpn.single('ovpn'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    res.json({ success: true, filename: req.file.filename });
});

router.post('/upload-image', uploadImage.single('image'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    res.json({ success: true, filename: req.file.filename });
});

// Serve uploaded images
router.use('/img', express.static(imagesDir));

// VPN connection control
router.get('/vpn/status', (req, res) => {
    res.json({
        connected: vpnTunnelUp && activeVpnProcess !== null,
        connecting: activeVpnProcess !== null && !vpnTunnelUp,
        logs: vpnLogs,
        ovpnFile: activeVpnFile,
        ip: activeVpnIp,
        gateway: vpnGateway,
        routeFailed: vpnRouteFailed,
        routeWarnings: vpnRouteFailed || vpnLogs.some(l => /route addition failed|ROUTE.*failed|NETSH: command failed/i.test(l)),
    });
});

/** Resolve / auto-install Nmap so bounty terminal can run scans on any machine. */
router.post('/tools/ensure-nmap', async (req, res) => {
    const logs = [];
    const onLog = (m) => logs.push(String(m));
    try {
        const info = await ensureNmap(onLog);
        res.json({
            success: true,
            path: info.path,
            quoted: info.quoted,
            npcap: info.npcap,
            installedNow: info.installedNow,
            logs,
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message || String(err),
            logs,
            hint: 'Install from https://nmap.org/download.html and retry Run Scan.',
        });
    }
});

router.get('/tools/nmap-status', (req, res) => {
    const { hasNpc } = require('../utils/nmap');
    const bin = findNmapBinary();
    res.json({
        installed: Boolean(bin),
        path: bin,
        npcap: hasNpc(),
    });
});

function pushVpnLog(plain, colored = plain) {
    vpnLogs.push(plain);
    if (vpnLogs.length > 500) vpnLogs.shift();
    if (global.vpnEmitter) {
        global.vpnEmitter.emit(
            'data',
            colored.endsWith('\n') || colored.endsWith('\r') ? colored : `${colored}\r\n`
        );
    }
}

function stopVpnLogWatch() {
    if (vpnLogWatchTimer) {
        clearInterval(vpnLogWatchTimer);
        vpnLogWatchTimer = null;
    }
}

function clearVpnElevatedMeta() {
    stopVpnLogWatch();
    vpnElevatedMeta = null;
}

function ingestOpenVpnLogLine(line) {
    if (!line.trim()) return;
    vpnLogs.push(`[OpenVPN] ${line.trim()}`);
    if (vpnLogs.length > 500) vpnLogs.shift();
    if (global.vpnEmitter) global.vpnEmitter.emit('data', `${line}\r\n`);

    if (/route addition failed|ROUTE.* failed|NETSH: command failed|command failed: returned error code/i.test(line)) {
        vpnRouteFailed = true;
    }

    const gatewayMatch = line.match(/net route: (?:ADD|add).*gateway (\d+\.\d+\.\d+\.\d+)/i)
        || line.match(/route gateway (\d+\.\d+\.\d+\.\d+)/i);
    if (gatewayMatch && gatewayMatch[1]) {
        vpnGateway = gatewayMatch[1];
    }

    if (line.includes('Initialization Sequence Completed')) {
        vpnTunnelUp = true;
        if (global.vpnEmitter) global.vpnEmitter.emit('status', { connected: true, file: path.basename(activeVpnFile || '') });
        if (activeVpnIp && vpnRouteFailed) {
            pushVpnLog('[System] Route push failed — attempting manual lab route repair...');
            tryFixVpnRoutes(activeVpnIp);
        }
    }

    const ipMatch = line.match(/Notified TAP-Windows driver to set a DHCP IP\/netmask of ([\d\.]+)/)
        || line.match(/ip -f inet addr add ([\d\.]+)/)
        || line.match(/ifconfig\s+\S+\s+(\d+\.\d+\.\d+\.\d+)\s+\d+\.\d+\.\d+\.\d+/i)
        || line.match(/netsh.*set address\s+\d+\s+static\s+(\d+\.\d+\.\d+\.\d+)/i)
        || line.match(/IPv4 MTU set to.*?(?:local|inet)\s+(\d+\.\d+\.\d+\.\d+)/);
    if (ipMatch && ipMatch[1] && !/^255\./.test(ipMatch[1])) {
        activeVpnIp = ipMatch[1];
        if (!vpnGateway) vpnGateway = guessVpnGateway(ipMatch[1]);
        if (global.vpnEmitter) global.vpnEmitter.emit('ip', ipMatch[1]);
        pushVpnLog(`[System] VPN IP Address Assigned: ${ipMatch[1]}`);
        if (vpnRouteFailed) {
            pushVpnLog('[System] Attempting manual lab route repair...');
            tryFixVpnRoutes(ipMatch[1]);
        }
    }
}

function attachVpnProcessHandlers(proc) {
    proc.on('error', (err) => {
        pushVpnLog(
            `[Error] Failed to spawn OpenVPN: ${err.message}${err.code ? ` (${err.code})` : ''}`,
            `\r\n\x1b[1;31m[Error]\x1b[0m Failed to spawn OpenVPN: ${err.message}\r\n`
        );
        activeVpnProcess = null;
        activeVpnFile = null;
        activeVpnIp = null;
        vpnTunnelUp = false;
        clearVpnElevatedMeta();
    });

    proc.stdout.on('data', (data) => {
        for (const line of data.toString().split(/\r?\n/)) {
            ingestOpenVpnLogLine(line);
        }
    });

    proc.stderr.on('data', (data) => {
        const str = data.toString();
        if (global.vpnEmitter) global.vpnEmitter.emit('data', `\x1b[31m${str}\x1b[0m`);
        for (const line of str.split(/\r?\n/)) {
            if (!line.trim()) continue;
            vpnLogs.push(`[Error] ${line.trim()}`);
            if (vpnLogs.length > 500) vpnLogs.shift();
            if (/NETSH|command failed|fatal error/i.test(line)) vpnRouteFailed = true;
        }
    });

    proc.on('close', (code) => {
        pushVpnLog(`[System] OpenVPN process exited with code ${code}`);
        if (global.vpnEmitter) global.vpnEmitter.emit('status', { connected: false });
        activeVpnProcess = null;
        activeVpnFile = null;
        activeVpnIp = null;
        vpnTunnelUp = false;
        clearVpnElevatedMeta();
    });
}

function startVpnLogTail(logPath, exitPath, pidPath) {
    let offset = 0;
    stopVpnLogWatch();
    vpnLogWatchTimer = setInterval(() => {
        try {
            if (fs.existsSync(logPath)) {
                const stat = fs.statSync(logPath);
                if (stat.size > offset) {
                    const fd = fs.openSync(logPath, 'r');
                    const len = stat.size - offset;
                    const buf = Buffer.alloc(len);
                    fs.readSync(fd, buf, 0, len, offset);
                    fs.closeSync(fd);
                    offset = stat.size;
                    for (const line of buf.toString('utf8').split(/\r?\n/)) {
                        ingestOpenVpnLogLine(line);
                    }
                }
            }
            if (pidPath && fs.existsSync(pidPath) && vpnElevatedMeta && !vpnElevatedMeta.pid) {
                const pid = Number(String(fs.readFileSync(pidPath, 'utf8')).trim());
                if (pid) vpnElevatedMeta.pid = pid;
            }
            if (exitPath && fs.existsSync(exitPath)) {
                const code = Number(String(fs.readFileSync(exitPath, 'utf8')).trim());
                pushVpnLog(`[System] OpenVPN process exited with code ${Number.isFinite(code) ? code : 1}`);
                if (global.vpnEmitter) global.vpnEmitter.emit('status', { connected: false });
                activeVpnProcess = null;
                activeVpnFile = null;
                activeVpnIp = null;
                vpnTunnelUp = false;
                clearVpnElevatedMeta();
            }
        } catch (e) {
            // Only log if it's not a generic ENOENT, to avoid spam
            if (e.code !== 'ENOENT') {
                pushVpnLog(`[Tail Error] ${e.message}`);
            }
        }
    }, 400);
}

function killElevatedOpenVpn() {
    const pid = vpnElevatedMeta?.pid;
    if (pid) {
        try {
            spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
        } catch { /* ignore */ }
    } else {
        // Fallback: only kill openvpn started for DEUS if we have no PID
        try {
            spawnSync('taskkill', ['/IM', 'openvpn.exe', '/F'], { windowsHide: true });
        } catch { /* ignore */ }
    }
    clearVpnElevatedMeta();
}

function spawnOpenVpnElevated(openVpnBin, configPath, onLog) {
    const id = Date.now();
    const userProfile = process.env.USERPROFILE;
    const ovpnConfigDir = path.join(userProfile, 'OpenVPN', 'config');
    const ovpnLogDir = path.join(userProfile, 'OpenVPN', 'log');

    if (!fs.existsSync(ovpnConfigDir)) fs.mkdirSync(ovpnConfigDir, { recursive: true });
    if (!fs.existsSync(ovpnLogDir)) fs.mkdirSync(ovpnLogDir, { recursive: true });

    const targetConfigPath = path.join(ovpnConfigDir, 'deus_target.ovpn');
    const logPath = path.join(ovpnLogDir, 'deus_target.log');

    // 1. Copy config
    fs.copyFileSync(configPath, targetConfigPath);
    
    // 2. Clear old log
    fs.writeFileSync(logPath, '', 'utf8');

    onLog('[System] VPN configuration copied to OpenVPN GUI folder.');
    onLog(`[System] Please click the OpenVPN icon in your Windows Taskbar (bottom right), right-click "deus_target", and select "Connect".`);
    onLog('[System] DEUS is now listening for the connection logs...');

    vpnElevatedMeta = { logPath, pid: null };

    const pseudo = {
        killed: false,
        kill() {
            if (this.killed) return;
            this.killed = true;
            onLog(`[System] Please right-click the OpenVPN icon in your Taskbar and select "Disconnect" for "deus_target".`);
            if (global.vpnEmitter) global.vpnEmitter.emit('status', { connected: false });
            activeVpnProcess = null;
            activeVpnFile = null;
            activeVpnIp = null;
            vpnTunnelUp = false;
        },
        stdout: { on() {} },
        stderr: { on() {} },
        on() {},
    };

    startVpnLogTail(logPath, null, null);
    return pseudo;
}

function spawnOpenVpnProcess(openVpnBin, configPath, onLog = () => {}) {
    const safeConfigPath = path.join(os.tmpdir(), `deus-ovpn-${Date.now()}.ovpn`);
    try {
        fs.copyFileSync(configPath, safeConfigPath);
        onLog(`[System] Config staged to TEMP (avoids non-ASCII path issues).`);
    } catch (e) {
        onLog(`[Error] Failed to stage config: ${e.message}`);
        throw e;
    }

    if (process.platform === 'win32' && !isWindowsAdmin()) {
        return spawnOpenVpnElevated(openVpnBin, safeConfigPath, onLog);
    }

    const args = ['--config', safeConfigPath, '--route-delay', '2', '--disable-dco', '--windows-driver', 'tap-windows6', '--verb', '3'];
    const proc = spawn(openVpnBin, args, {
        windowsHide: true,
        shell: false,
    });
    attachVpnProcessHandlers(proc);
    return proc;
}

router.post('/vpn/connect', async (req, res) => {
    const { ovpnFile, wsId } = req.body;
    if (!ovpnFile) return res.status(400).json({ error: 'ovpnFile is required' });

    let safePath = path.resolve(ovpnDir, path.basename(ovpnFile));
    if (wsId) {
        const wsSafePath = path.join(projectsDir, wsId, 'vpn configuration files', path.basename(ovpnFile));
        if (fs.existsSync(wsSafePath)) {
            safePath = wsSafePath;
        }
    }

    if (!fs.existsSync(safePath)) {
        return res.status(400).json({ error: 'VPN configuration file not found at: ' + safePath });
    }

    if (activeVpnProcess) {
        return res.status(400).json({ error: 'VPN connection is already active' });
    }

    vpnLogs = [`[System] Initiating connection using ${path.basename(ovpnFile)}...`];
    activeVpnFile = ovpnFile;
    activeVpnIp = null;
    vpnGateway = null;
    vpnRouteFailed = false;
    vpnTunnelUp = false;
    clearVpnElevatedMeta();

    const onLog = (msg) => {
        const plain = String(msg);
        const colored = /CRITICAL|Error|failed/i.test(plain)
            ? `\x1b[1;31m${plain}\x1b[0m`
            : /Installer|Downloading|Trying|UAC|Administrator/i.test(plain)
                ? `\x1b[1;33m${plain}\x1b[0m`
                : plain;
        pushVpnLog(plain, colored);
    };

    try {
        let openVpnBin = findOpenVpnBinary();
        if (!openVpnBin) {
            openVpnBin = await ensureOpenVpn(onLog);
        } else {
            onLog(`[System] Found OpenVPN at: ${openVpnBin}`);
        }

        if (process.platform === 'win32' && isWindowsAdmin()) {
            onLog('[System] Backend is elevated — OpenVPN can configure TAP/netsh.');
        }

        activeVpnProcess = spawnOpenVpnProcess(openVpnBin, safePath, onLog);
        res.json({
            success: true,
            message: 'OpenVPN process spawned',
            openVpnPath: openVpnBin,
            elevated: process.platform === 'win32' && !isWindowsAdmin(),
        });
    } catch (err) {
        activeVpnProcess = null;
        activeVpnFile = null;
        clearVpnElevatedMeta();
        const message = err.message || String(err);
        if (!vpnLogs.some(l => l.includes('CRITICAL'))) {
            pushVpnLog(`[Error] ${message}`);
        }
        res.status(500).json({
            error: message,
            hint: 'Install OpenVPN Community from https://openvpn.net/community-downloads/ or set OPENVPN_PATH to openvpn.exe',
        });
    }
});

router.post('/vpn/fix-routes', (req, res) => {
    if (!activeVpnProcess || !activeVpnIp) {
        return res.status(400).json({ error: 'VPN is not connected' });
    }
    const results = tryFixVpnRoutes(activeVpnIp);
    res.json({ success: true, results, gateway: vpnGateway || guessVpnGateway(activeVpnIp) });
});

router.post('/vpn/test-target', (req, res) => {
    const targetIp = (req.body?.targetIp || '').trim();
    if (!targetIp) return res.status(400).json({ error: 'targetIp is required' });

    const reach = testTargetReachability(targetIp);
    const routeWarnings = vpnRouteFailed || vpnLogs.some(l => /route addition failed|ROUTE.*failed/i.test(l));

    let recommendation = '';
    if (!activeVpnProcess) {
        recommendation = 'Connect to the lab VPN before scanning the target.';
    } else if (routeWarnings) {
        recommendation = 'VPN routes may be missing. Run as Administrator or click "Repair Routes" in the scan panel.';
    } else if (!reach.pingOk && reach.tcpOk === false) {
        recommendation = 'Target may block ICMP. Use nmap with -Pn (enabled by default for lab scans).';
    } else if (!reach.pingOk && reach.tcpOk === true) {
        recommendation = 'ICMP is blocked but TCP port 80 responded — VPN routing looks OK. Use nmap with -Pn.';
    } else if (reach.pingOk || reach.tcpOk) {
        recommendation = 'Target appears reachable through the VPN tunnel.';
    }

    res.json({
        vpnConnected: activeVpnProcess !== null,
        vpnIp: activeVpnIp,
        routeWarnings,
        ...reach,
        recommendation,
    });
});

router.post('/vpn/wslpath', (req, res) => {
    const { ovpnFile, wsId } = req.body;
    if (!ovpnFile) return res.status(400).json({ error: 'ovpnFile is required' });

    let safePath = path.resolve(ovpnDir, path.basename(ovpnFile));
    if (wsId) {
        const wsSafePath = path.join(projectsDir, wsId, 'vpn configuration files', path.basename(ovpnFile));
        if (fs.existsSync(wsSafePath)) {
            safePath = wsSafePath;
        }
    }

    // Convert Windows path to WSL path
    // e.g., C:\Users\emilt\... -> /mnt/c/Users/emilt/...
    let wslPath = safePath.replace(/\\/g, '/');
    if (wslPath.match(/^[a-zA-Z]:/)) {
        const drive = wslPath.charAt(0).toLowerCase();
        wslPath = `/mnt/${drive}${wslPath.substring(2)}`;
    }

    res.json({ wslPath });
});

router.post('/vpn/disconnect', (req, res) => {
    if (!activeVpnProcess) {
        activeVpnFile = null;
        clearVpnElevatedMeta();
        return res.json({ success: true, message: 'No active VPN process' });
    }
    try {
        if (typeof activeVpnProcess.kill === 'function') activeVpnProcess.kill();
        else killElevatedOpenVpn();
        activeVpnProcess = null;
        activeVpnFile = null;
        activeVpnIp = null;
        vpnGateway = null;
        vpnRouteFailed = false;
        vpnTunnelUp = false;
        if (!vpnLogs.some(l => /Disconnected by user/i.test(l))) {
            vpnLogs.push('[System] Disconnected by user.');
        }
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: `Failed to terminate VPN: ${e.message}` });
    }
});

// --- NEW ENHANCEMENT: Sync Execution API for AI CTF Engine ---
// This allows the frontend script to execute a command and capture the output JSON
// instead of only pushing it to the interactive WebSocket PTY.


router.post('/vpn/winpath', (req, res) => {
    const { ovpnFile, wsId } = req.body;
    if (!ovpnFile) return res.status(400).json({ error: 'ovpnFile is required' });
    
    let safePath = path.resolve(ovpnDir, path.basename(ovpnFile));
    if (wsId) {
        const wsSafePath = path.join(projectsDir, wsId, 'vpn configuration files', path.basename(ovpnFile));
        if (fs.existsSync(wsSafePath)) {
            safePath = wsSafePath;
        }
    }
    res.json({ winPath: safePath, winDir: path.dirname(safePath) });
});

router.post('/vpn/set-status', (req, res) => {
    const { connected, connecting, ip, log } = req.body;
    if (connected !== undefined) {
        vpnTunnelUp = connected;
        if (connected && !activeVpnProcess) {
            activeVpnProcess = { mock: true, kill: () => { activeVpnProcess = null; } };
        }
    } else if (connecting) {
        vpnTunnelUp = false;
        if (!activeVpnProcess) {
            activeVpnProcess = { mock: true, kill: () => { activeVpnProcess = null; } };
        }
    }
    if (ip !== undefined) {
        activeVpnIp = ip;
    }
    if (log !== undefined) {
        pushVpnLog(log);
    }
    res.json({ success: true });
});

router.post('/exec', (req, res) => {
    const { command, shellType, cwd } = req.body;
    if (!command) return res.status(400).json({ error: "Missing command" });

    try {
        const platform = os.platform();
        let finalCwd = cwd || path.resolve(__dirname, '../..'); // Default to repo root
        
        let shellCmd = os.platform() === 'win32' ? 'powershell.exe' : 'bash';
        let args = [];
        
        if (platform === 'win32') {
            if (shellType === 'wsl') {
                shellCmd = 'wsl.exe';
                args = ['bash', '-lc', command];
            } else if (shellType === 'cmd') {
                shellCmd = 'cmd.exe';
                args = ['/c', command];
            } else {
                shellCmd = 'powershell.exe';
                args = ['-ExecutionPolicy', 'Bypass', '-NoProfile', '-Command', command];
            }
        } else {
            args = ['-c', command];
        }

        const child = spawnSync(shellCmd, args, {
            cwd: finalCwd,
            encoding: 'utf8',
            timeout: 120000, // 2 minutes max per command
            windowsHide: true,
            env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
        });

        res.json({
            command,
            stdout: child.stdout || '',
            stderr: child.stderr || '',
            status: child.status,
            error: child.error ? child.error.message : null
        });
    } catch (e) {
        res.status(500).json({ error: `Failed to execute: ${e.message}` });
    }
});


// PASSIVE VPN DETECTION
router.get('/vpn/auto-status', async (req, res) => {
    let connected = false;
    let ip = null;
    let osEnv = null;

    // 1. Check WSL for any tun* interface
    try {
        const { exec } = require('child_process');
        const util = require('util');
        const execAsync = util.promisify(exec);
        
        const { stdout } = await execAsync('wsl -e ip -4 addr show');
        // Match e.g., "inet 10.8.116.16/16 brd ... tun0" or "tun1"
        const tunMatch = stdout.match(/tun\d+:.+?inet\s+([10]\d{1,2}\.\d{1,3}\.\d{1,3}\.\d{1,3})/s);
        if (tunMatch && tunMatch[1]) {
            connected = true;
            ip = tunMatch[1];
            osEnv = 'wsl';
        }
    } catch(e) {
        // Ignore wsl errors
    }

    // 2. If not WSL, check Windows interfaces for 10.x.x.x typically associated with VPN
    if (!connected) {
        const os = require('os');
        const interfaces = os.networkInterfaces();
        for (const [name, ifaces] of Object.entries(interfaces)) {
            // Usually OpenVPN adapters are named 'OpenVPN Data Channel Offload' or 'Ethernet 2' etc.
            // We'll just look for an IPv4 address starting with 10.
            // (assuming the user's CTF VPN uses 10.x.x.x space like THM/HTB)
            for (const iface of ifaces) {
                if (iface.family === 'IPv4' && !iface.internal) {
                    // HTB / THM IPs usually 10.8.x.x, 10.10.x.x, 10.14.x.x etc.
                    // We'll broaden to any 10.x.x.x that isn't the primary LAN if possible, 
                    // or just any 10.x.x.x if they are on a 192.168.x.x home network.
                    if (iface.address.startsWith('10.') || name.toLowerCase().includes('openvpn') || name.toLowerCase().includes('tap') || name.toLowerCase().includes('tun')) {
                        // Some home networks use 10.x.x.x. If the user's home network is 10.x, this might false positive.
                        // But usually CTF players use 192.168.x.x or 172.16.x.x at home.
                        connected = true;
                        ip = iface.address;
                        osEnv = 'windows';
                        break;
                    }
                }
            }
            if (connected) break;
        }
    }

    res.json({
        connected,
        ip,
        osEnv
    });
});

module.exports = router;
