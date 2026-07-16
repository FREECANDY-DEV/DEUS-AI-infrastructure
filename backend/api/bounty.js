const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const multer = require('multer');
const EventEmitter = require('events');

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
let vpnLogs = [];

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
        connected: activeVpnProcess !== null,
        logs: vpnLogs,
        ovpnFile: activeVpnFile,
        ip: activeVpnIp
    });
});

router.post('/vpn/connect', (req, res) => {
    const { ovpnFile } = req.body;
    if (!ovpnFile) return res.status(400).json({ error: 'ovpnFile is required' });
    
    const safePath = path.resolve(ovpnDir, path.basename(ovpnFile));
    if (!fs.existsSync(safePath)) {
        return res.status(400).json({ error: 'VPN configuration file not found' });
    }
    
    if (activeVpnProcess) {
        return res.status(400).json({ error: 'VPN connection is already active' });
    }
    
    vpnLogs = [`[System] Initiating connection using ${path.basename(ovpnFile)}...`];
    activeVpnFile = ovpnFile;
    
    const args = ['--config', safePath];
    try {
        const openVpnPath = process.platform === 'win32' ? '"C:\\Program Files\\OpenVPN\\bin\\openvpn.exe"' : 'openvpn';
        activeVpnProcess = spawn(process.platform === 'win32' ? 'C:\\Program Files\\OpenVPN\\bin\\openvpn.exe' : 'openvpn', args);
        
        activeVpnProcess.on('error', (err) => {
            let errorMsgPlain = `[Error] Failed to spawn OpenVPN: ${err.message}`;
            let errorMsgColored = `\r\n[Error] Failed to spawn OpenVPN: ${err.message}\r\n`;
            
            if (err.code === 'ENOENT') {
                errorMsgPlain = `[CRITICAL ERROR] OpenVPN is not installed or not in your system PATH!\n\n` +
                           `Attempting to automatically install OpenVPN via winget... Please wait.`;
                           
                errorMsgColored = `\r\n\x1b[1;31m[CRITICAL ERROR]\x1b[0m OpenVPN is not installed or not in your system PATH!\r\n\r\n` +
                           `\x1b[1;33mAttempting to automatically install OpenVPN via winget... Please wait.\x1b[0m\r\n`;
                           
                vpnLogs.push(errorMsgPlain);
                if (global.vpnEmitter) global.vpnEmitter.emit('data', errorMsgColored);
                
                // Spawn automatic installer
                const installProcess = spawn('powershell.exe', ['-NoProfile', '-Command', 'winget install OpenVPNTechnologies.OpenVPN --accept-source-agreements --accept-package-agreements --silent']);
                
                installProcess.stdout.on('data', (data) => {
                    const str = data.toString();
                    if (global.vpnEmitter) global.vpnEmitter.emit('data', str);
                    vpnLogs.push(`[Installer] ${str.trim()}`);
                });
                
                installProcess.stderr.on('data', (data) => {
                    const str = data.toString();
                    if (global.vpnEmitter) global.vpnEmitter.emit('data', `\x1b[31m${str}\x1b[0m`);
                    vpnLogs.push(`[Installer Error] ${str.trim()}`);
                });
                
                installProcess.on('close', (code) => {
                    const doneMsgPlain = `[System] Installation finished (Code: ${code}). Please try establishing the connection again! (Note: You may need to restart the application completely if the system PATH was updated).`;
                    const doneMsgColored = `\r\n\x1b[1;32m[System]\x1b[0m Installation finished (Code: ${code}). Please try establishing the connection again! \x1b[90m(Note: You may need to restart the application completely if the system PATH was updated).\x1b[0m\r\n`;
                    vpnLogs.push(doneMsgPlain);
                    if (global.vpnEmitter) global.vpnEmitter.emit('data', doneMsgColored);
                });
                
                activeVpnProcess = null;
                activeVpnFile = null;
                return;
            }
            vpnLogs.push(errorMsgPlain);
            if (global.vpnEmitter) global.vpnEmitter.emit('data', errorMsgColored);
            activeVpnProcess = null;
            activeVpnFile = null;
        });
        
        activeVpnProcess.stdout.on('data', (data) => {
            const str = data.toString();
            if (global.vpnEmitter) global.vpnEmitter.emit('data', str);
            const lines = str.split('\n');
            lines.forEach(line => {
                if (line.trim()) {
                    vpnLogs.push(`[OpenVPN] ${line.trim()}`);
                    if (vpnLogs.length > 500) vpnLogs.shift();
                    
                    // Look for successful connection and IP
                    if (line.includes('Initialization Sequence Completed')) {
                        if (global.vpnEmitter) global.vpnEmitter.emit('status', { connected: true, file: path.basename(activeVpnFile) });
                    }
                    
                    // Extract assigned IP
                    const ipMatch = line.match(/IPv4 MTU set to.*?(?:local|inet) ([\d\.]+)/) || line.match(/Notified TAP-Windows driver to set a DHCP IP\/netmask of ([\d\.]+)/) || line.match(/ip -f inet addr add ([\d\.]+)/);
                    if (ipMatch && ipMatch[1]) {
                        activeVpnIp = ipMatch[1];
                        if (global.vpnEmitter) global.vpnEmitter.emit('ip', ipMatch[1]);
                        vpnLogs.push(`[System] VPN IP Address Assigned: ${ipMatch[1]}`);
                    }
                }
            });
        });

        activeVpnProcess.stderr.on('data', (data) => {
            const str = data.toString();
            if (global.vpnEmitter) global.vpnEmitter.emit('data', `\x1b[31m${str}\x1b[0m`);
            const lines = str.split('\n');
            lines.forEach(line => {
                if (line.trim()) {
                    vpnLogs.push(`[Error] ${line.trim()}`);
                    if (vpnLogs.length > 500) vpnLogs.shift();
                }
            });
        });

        activeVpnProcess.on('close', (code) => {
            vpnLogs.push(`[System] OpenVPN process exited with code ${code}`);
            if (global.vpnEmitter) global.vpnEmitter.emit('status', { connected: false });
            activeVpnProcess = null;
            activeVpnFile = null;
            activeVpnIp = null;
        });

        res.json({ success: true, message: 'OpenVPN process spawned' });
    } catch(err) {
        activeVpnProcess = null;
        activeVpnFile = null;
        vpnLogs.push(`[Error] Failed to spawn OpenVPN: ${err.message}`);
        res.status(500).json({ error: `Failed to spawn OpenVPN: ${err.message}. Make sure openvpn is in your system PATH.` });
    }
});

router.post('/vpn/disconnect', (req, res) => {
    if (!activeVpnProcess) {
        activeVpnFile = null;
        return res.json({ success: true, message: 'No active VPN process' });
    }
    try {
        activeVpnProcess.kill();
        activeVpnProcess = null;
        activeVpnFile = null;
        vpnLogs.push('[System] Disconnected by user.');
        res.json({ success: true });
    } catch(e) {
        res.status(500).json({ error: `Failed to terminate VPN: ${e.message}` });
    }
});

module.exports = router;
