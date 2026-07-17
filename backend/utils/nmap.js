/**
 * Portable Nmap discovery + install (Windows / Linux / macOS).
 * Same idea as OpenVPN: don't assume PATH or winget.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const http = require('http');
const { spawn, spawnSync } = require('child_process');

function which(cmd) {
    try {
        if (process.platform === 'win32') {
            const r = spawnSync('where.exe', [cmd], { encoding: 'utf8', windowsHide: true });
            if (r.status !== 0) return null;
            const first = (r.stdout || '').split(/\r?\n/).map(s => s.trim()).find(Boolean);
            return first && fs.existsSync(first) ? first : null;
        }
        const r = spawnSync('which', [cmd], { encoding: 'utf8' });
        if (r.status !== 0) return null;
        const first = (r.stdout || '').trim().split(/\r?\n/)[0];
        return first && fs.existsSync(first) ? first : null;
    } catch {
        return null;
    }
}

function winCandidates() {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    const home = os.homedir();
    return [
        process.env.NMAP_PATH,
        path.join(pf86, 'Nmap', 'nmap.exe'),
        path.join(pf, 'Nmap', 'nmap.exe'),
        local && path.join(local, 'Programs', 'Nmap', 'nmap.exe'),
        path.join(home, 'scoop', 'apps', 'nmap', 'current', 'nmap.exe'),
        path.join('C:\\ProgramData', 'chocolatey', 'bin', 'nmap.exe'),
    ].filter(Boolean);
}

function unixCandidates() {
    return [
        process.env.NMAP_PATH,
        '/usr/bin/nmap',
        '/usr/local/bin/nmap',
        '/opt/homebrew/bin/nmap',
        path.join(os.homedir(), 'homebrew', 'bin', 'nmap'),
    ].filter(Boolean);
}

function findNmapBinary() {
    if (process.env.NMAP_PATH && fs.existsSync(process.env.NMAP_PATH)) return process.env.NMAP_PATH;
    const fromPath = which('nmap') || which('nmap.exe');
    if (fromPath) return fromPath;
    for (const p of (process.platform === 'win32' ? winCandidates() : unixCandidates())) {
        if (p && fs.existsSync(p)) return p;
    }
    return null;
}

function hasNpc() {
    if (process.platform !== 'win32') return true;
    const hits = [
        path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'Npc.sys'),
        path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'drivers', 'npcap.sys'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Npcap', 'NPFInstall.exe'),
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Npcap', 'NPFInstall.exe'),
    ];
    if (hits.some(p => fs.existsSync(p))) return true;
    try {
        const r = spawnSync('sc.exe', ['query', 'npcap'], { encoding: 'utf8', windowsHide: true });
        if (/RUNNING|STOPPED/i.test(r.stdout || '')) return true;
    } catch { /* ignore */ }
    return false;
}

function downloadFile(url, dest, redirectsLeft = 5) {
    return new Promise((resolve, reject) => {
        const mod = url.startsWith('https') ? https : http;
        const req = mod.get(url, { headers: { 'User-Agent': 'DEUS-AI-Nmap-Installer' } }, (res) => {
            if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
                if (redirectsLeft <= 0) return reject(new Error('Too many redirects'));
                res.resume();
                return downloadFile(res.headers.location, dest, redirectsLeft - 1).then(resolve, reject);
            }
            if (res.statusCode !== 200) {
                res.resume();
                return reject(new Error(`Download failed HTTP ${res.statusCode}`));
            }
            const out = fs.createWriteStream(dest);
            res.pipe(out);
            out.on('finish', () => out.close(() => resolve(dest)));
            out.on('error', reject);
        });
        req.on('error', reject);
        req.setTimeout(180000, () => req.destroy(new Error('Download timed out')));
    });
}

function runCaptured(command, args, opts = {}) {
    return new Promise((resolve) => {
        const child = spawn(command, args, {
            windowsHide: true,
            shell: Boolean(opts.shell),
        });
        let stdout = '';
        let stderr = '';
        child.stdout?.on('data', (d) => {
            stdout += d.toString();
            opts.onData?.(d.toString());
        });
        child.stderr?.on('data', (d) => {
            stderr += d.toString();
            opts.onData?.(d.toString());
        });
        child.on('error', (err) => resolve({ code: 1, stdout, stderr: err.message }));
        child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
    });
}

function findWinget() {
    const hits = [
        which('winget'),
        path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'winget.exe'),
    ];
    for (const h of hits) if (h && fs.existsSync(h)) return h;
    return null;
}

function findChoco() {
    return which('choco') || (fs.existsSync('C:\\ProgramData\\chocolatey\\bin\\choco.exe')
        ? 'C:\\ProgramData\\chocolatey\\bin\\choco.exe'
        : null);
}

async function installViaWinget(onLog) {
    const winget = findWinget();
    if (!winget) {
        onLog('winget not available — skipping.');
        return false;
    }
    onLog(`Trying winget (${winget})...`);
    const r = await runCaptured(winget, [
        'install', 'Insecure.Nmap',
        '--accept-source-agreements', '--accept-package-agreements', '--silent', '--disable-interactivity',
    ], { onData: (s) => onLog(s.trim()) });
    return r.code === 0 || Boolean(findNmapBinary());
}

async function installViaChoco(onLog) {
    const choco = findChoco();
    if (!choco) {
        onLog('Chocolatey not available — skipping.');
        return false;
    }
    onLog('Trying Chocolatey nmap...');
    const r = await runCaptured(choco, ['install', 'nmap', '-y'], { onData: (s) => onLog(s.trim()) });
    return r.code === 0 || Boolean(findNmapBinary());
}

function runElevated(filePath, args, onLog) {
    return new Promise((resolve) => {
        const q = (s) => String(s).replace(/'/g, "''");
        const argList = args.map(a => `'${q(a)}'`).join(',');
        const ps = [
            `$p = Start-Process -FilePath '${q(filePath)}' -ArgumentList @(${argList}) -Verb RunAs -Wait -PassThru`,
            'if ($null -eq $p) { exit 1223 }',
            'exit $p.ExitCode',
        ].join('; ');
        onLog('Requesting Administrator (UAC) for Nmap installer…');
        const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
            windowsHide: false,
        });
        child.on('error', (err) => resolve({ code: 1, error: err.message }));
        child.on('close', (code) => resolve({ code: code ?? 1 }));
    });
}

async function installViaOfficialSetup(onLog) {
    const urls = [
        'https://nmap.org/dist/nmap-7.95-setup.exe',
        'https://nmap.org/dist/nmap-7.94-setup.exe',
    ];
    const tmp = path.join(os.tmpdir(), `deus-nmap-setup-${Date.now()}.exe`);
    let ok = false;
    for (const url of urls) {
        try {
            onLog(`Downloading official Nmap installer:\n  ${url}`);
            await downloadFile(url, tmp);
            const size = fs.statSync(tmp).size;
            if (size < 1_000_000) {
                onLog(`Download too small (${size} bytes) — next mirror…`);
                try { fs.unlinkSync(tmp); } catch { /* ignore */ }
                continue;
            }
            onLog(`Downloaded ${(size / 1024 / 1024).toFixed(1)} MB`);
            ok = true;
            break;
        } catch (e) {
            onLog(`Download failed: ${e.message}`);
        }
    }
    if (!ok) return false;

    // NSIS silent install. Npcap may still need a separate approve in some setups.
    const r = await runElevated(tmp, ['/S'], onLog);
    onLog(`Installer exit code: ${r.code}`);
    // Give the installer a moment to finish writing files
    for (let i = 0; i < 15; i++) {
        await new Promise(res => setTimeout(res, 1000));
        if (findNmapBinary()) {
            try { fs.unlinkSync(tmp); } catch { /* ignore */ }
            return true;
        }
    }
    onLog('Opening installer UI as fallback — finish the wizard, then click Run Scan again.');
    try {
        spawn('cmd.exe', ['/c', 'start', '', tmp], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
    } catch { /* ignore */ }
    return Boolean(findNmapBinary());
}

async function installViaApt(onLog) {
    if (!which('apt-get')) return false;
    onLog('Trying apt-get install nmap...');
    const r = await runCaptured('sh', ['-c', 'sudo -n apt-get update -qq && sudo -n apt-get install -y nmap'], {
        onData: (s) => onLog(s.trim()),
    });
    return r.code === 0 || Boolean(findNmapBinary());
}

async function installViaBrew(onLog) {
    const brew = which('brew');
    if (!brew) return false;
    onLog('Trying brew install nmap...');
    const r = await runCaptured(brew, ['install', 'nmap'], { onData: (s) => onLog(s.trim()) });
    return r.code === 0 || Boolean(findNmapBinary());
}

function quoteForShell(bin) {
    if (process.platform === 'win32') {
        if (/\s/.test(bin) || /[&<>|()^]/.test(bin)) return `"${bin}"`;
        return bin;
    }
    if (/[^a-zA-Z0-9_\/.\-]/.test(bin)) return `'${bin.replace(/'/g, `'\\''`)}'`;
    return bin;
}

function manualHelp() {
    if (process.platform === 'win32') {
        return [
            'Nmap is not installed.',
            'Install once: https://nmap.org/download.html#windows',
            'Also install Npcap (for -sS SYN scans).',
            'Or set NMAP_PATH to the full path of nmap.exe',
        ].join('\n');
    }
    if (process.platform === 'darwin') return 'Install Nmap: brew install nmap';
    return 'Install Nmap: sudo apt install nmap';
}

/**
 * @param {(msg: string) => void} onLog
 * @returns {Promise<{ path: string, quoted: string, npcap: boolean, installedNow: boolean }>}
 */
async function ensureNmap(onLog = () => {}) {
    let bin = findNmapBinary();
    let installedNow = false;
    if (bin) {
        onLog(`Found Nmap at: ${bin}`);
    } else {
        onLog('Nmap not found — starting portable auto-install…');
        let ok = false;
        if (process.platform === 'win32') {
            ok = (await installViaWinget(onLog))
                || (await installViaChoco(onLog))
                || (await installViaOfficialSetup(onLog));
        } else if (process.platform === 'darwin') {
            ok = await installViaBrew(onLog);
        } else {
            ok = await installViaApt(onLog);
        }
        bin = findNmapBinary();
        installedNow = Boolean(bin);
        if (!bin) {
            const help = manualHelp();
            onLog(help);
            const err = new Error(help);
            err.code = 'NMAP_MISSING';
            throw err;
        }
        if (ok) onLog(`Nmap ready at: ${bin}`);
    }

    const npcap = hasNpc();
    if (process.platform === 'win32' && !npcap) {
        onLog('Npc not detected — SYN scans (-sS) may fail. Use -sT (Connect scan) or install Npcap.');
    }

    return {
        path: bin,
        quoted: quoteForShell(bin),
        npcap,
        installedNow,
    };
}

module.exports = {
    findNmapBinary,
    ensureNmap,
    hasNpc,
    quoteForShell,
    manualHelp,
};
