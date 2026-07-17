/**
 * Portable OpenVPN discovery + install helpers.
 * Works across machines without assuming winget, a fixed install path, or PATH.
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

function winCandidatePaths() {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    const home = os.homedir();
    const list = [
        process.env.OPENVPN_PATH,
        path.join(pf, 'OpenVPN', 'bin', 'openvpn.exe'),
        path.join(pf86, 'OpenVPN', 'bin', 'openvpn.exe'),
        path.join(pf, 'OpenVPN Connect', 'openvpn-cli.exe'),
        path.join(pf, 'OpenVPN Connect', 'ovpncli.exe'),
        local && path.join(local, 'Programs', 'OpenVPN', 'bin', 'openvpn.exe'),
        path.join(home, 'scoop', 'apps', 'openvpn', 'current', 'bin', 'openvpn.exe'),
        path.join('C:\\ProgramData', 'chocolatey', 'bin', 'openvpn.exe'),
        path.join(pf, 'Git', 'usr', 'bin', 'openvpn.exe'),
    ].filter(Boolean);

    // winget / store style layouts under LocalAppData Packages (rare but cheap to scan top-level)
    try {
        const packages = path.join(local, 'Microsoft', 'WinGet', 'Packages');
        if (fs.existsSync(packages)) {
            for (const name of fs.readdirSync(packages)) {
                if (!/openvpn/i.test(name)) continue;
                const root = path.join(packages, name);
                const hit = findFileRecursive(root, 'openvpn.exe', 4);
                if (hit) list.push(hit);
            }
        }
    } catch { /* ignore */ }

    return list;
}

function unixCandidatePaths() {
    return [
        process.env.OPENVPN_PATH,
        '/usr/sbin/openvpn',
        '/usr/bin/openvpn',
        '/usr/local/sbin/openvpn',
        '/usr/local/bin/openvpn',
        '/opt/homebrew/sbin/openvpn',
        '/opt/homebrew/bin/openvpn',
        path.join(os.homedir(), 'homebrew', 'sbin', 'openvpn'),
    ].filter(Boolean);
}

function findFileRecursive(dir, filename, maxDepth) {
    if (maxDepth < 0 || !fs.existsSync(dir)) return null;
    try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const ent of entries) {
            const full = path.join(dir, ent.name);
            if (ent.isFile() && ent.name.toLowerCase() === filename.toLowerCase()) return full;
            if (ent.isDirectory()) {
                const found = findFileRecursive(full, filename, maxDepth - 1);
                if (found) return found;
            }
        }
    } catch { /* ignore */ }
    return null;
}

/** @returns {string|null} absolute path to openvpn binary */
function findOpenVpnBinary() {
    if (process.env.OPENVPN_PATH && fs.existsSync(process.env.OPENVPN_PATH)) {
        return process.env.OPENVPN_PATH;
    }

    const fromPath = which('openvpn') || which('openvpn.exe');
    if (fromPath) return fromPath;

    const candidates = process.platform === 'win32' ? winCandidatePaths() : unixCandidatePaths();
    for (const p of candidates) {
        if (p && fs.existsSync(p)) return p;
    }
    return null;
}

function runCaptured(command, args, opts = {}) {
    return new Promise((resolve) => {
        const child = spawn(command, args, {
            windowsHide: true,
            shell: Boolean(opts.shell),
            env: { ...process.env, ...(opts.env || {}) },
        });
        let stdout = '';
        let stderr = '';
        child.stdout?.on('data', (d) => {
            stdout += d.toString();
            opts.onData?.(d.toString(), false);
        });
        child.stderr?.on('data', (d) => {
            stderr += d.toString();
            opts.onData?.(d.toString(), true);
        });
        child.on('error', (err) => {
            resolve({ code: 1, stdout, stderr: stderr + String(err.message), error: err });
        });
        child.on('close', (code) => {
            resolve({ code: code ?? 1, stdout, stderr });
        });
    });
}

function downloadFile(url, dest, redirectsLeft = 5) {
    return new Promise((resolve, reject) => {
        const mod = url.startsWith('https') ? https : http;
        const req = mod.get(url, { headers: { 'User-Agent': 'DEUS-AI-OpenVPN-Installer' } }, (res) => {
            if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
                if (redirectsLeft <= 0) return reject(new Error('Too many redirects'));
                res.resume();
                return downloadFile(res.headers.location, dest, redirectsLeft - 1).then(resolve, reject);
            }
            if (res.statusCode !== 200) {
                res.resume();
                return reject(new Error(`Download failed HTTP ${res.statusCode} for ${url}`));
            }
            const out = fs.createWriteStream(dest);
            res.pipe(out);
            out.on('finish', () => out.close(() => resolve(dest)));
            out.on('error', reject);
        });
        req.on('error', reject);
        req.setTimeout(120000, () => {
            req.destroy(new Error('Download timed out'));
        });
    });
}

function archMsiName() {
    const a = process.arch;
    if (a === 'arm64') return 'openvpn-latest-stable-arm64.msi';
    if (a === 'ia32') return 'openvpn-latest-stable-x86.msi';
    return 'openvpn-latest-stable-amd64.msi';
}

function findWinget() {
    const hits = [
        which('winget'),
        path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'winget.exe'),
        path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'WindowsApps', 'Microsoft.DesktopAppInstaller_8wekyb3d8bbwe', 'winget.exe'),
    ];
    for (const h of hits) {
        if (h && fs.existsSync(h)) return h;
    }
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
        onLog('[Installer] winget not available — skipping.');
        return false;
    }
    onLog(`[Installer] Trying winget (${winget})...`);
    const r = await runCaptured(winget, [
        'install', 'OpenVPNTechnologies.OpenVPN',
        '--accept-source-agreements', '--accept-package-agreements', '--silent', '--disable-interactivity',
    ], { onData: (s) => onLog(`[Installer] ${s.trim()}`) });
    return r.code === 0 || Boolean(findOpenVpnBinary());
}

async function installViaChoco(onLog) {
    const choco = findChoco();
    if (!choco) {
        onLog('[Installer] Chocolatey not available — skipping.');
        return false;
    }
    onLog('[Installer] Trying Chocolatey...');
    const r = await runCaptured(choco, ['install', 'openvpn', '-y'], {
        onData: (s) => onLog(`[Installer] ${s.trim()}`),
    });
    return r.code === 0 || Boolean(findOpenVpnBinary());
}

function isWindowsAdmin() {
    if (process.platform !== 'win32') return false;
    try {
        const r = spawnSync('net', ['session'], { windowsHide: true, encoding: 'utf8' });
        return r.status === 0;
    } catch {
        return false;
    }
}

function explainMsiexecCode(code) {
    const map = {
        0: 'success',
        1602: 'user cancelled install',
        1603: 'fatal error during install (often missing Administrator / driver rights)',
        1618: 'another install is already running',
        1619: 'package could not be opened',
        1625: 'install blocked by system policy',
        1633: 'unsupported platform / architecture',
        1223: 'UAC elevation cancelled by user',
        3010: 'success — reboot required',
    };
    return map[code] || `unknown msiexec code`;
}

/** Run msiexec elevated via UAC (works on any Windows machine without winget). */
function runElevatedMsiexec(msiPath, quiet, onLog) {
    return new Promise((resolve) => {
        const ui = quiet ? '/qn' : '/qb';
        // Escape for PowerShell single-quoted string
        const msiEsc = String(msiPath).replace(/'/g, "''");
        const ps = [
            `$msi = '${msiEsc}'`,
            `$argList = @('/i', $msi, '${ui}', '/norestart')`,
            'try {',
            '  $p = Start-Process -FilePath msiexec.exe -ArgumentList $argList -Verb RunAs -Wait -PassThru',
            '  if ($null -eq $p) { exit 1223 }',
            '  exit $p.ExitCode',
            '} catch {',
            '  Write-Error $_.Exception.Message',
            '  exit 1223',
            '}',
        ].join('; ');

        onLog(quiet
            ? '[Installer] Requesting Administrator (UAC) for silent MSI install…'
            : '[Installer] Opening OpenVPN installer with Administrator (UAC) — approve the prompt…');

        const child = spawn('powershell.exe', [
            '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps,
        ], { windowsHide: false });

        let stderr = '';
        child.stderr?.on('data', (d) => { stderr += d.toString(); });
        child.stdout?.on('data', (d) => {
            const s = d.toString().trim();
            if (s) onLog(`[Installer] ${s}`);
        });
        child.on('error', (err) => {
            onLog(`[Installer] Elevation failed: ${err.message}`);
            resolve({ code: 1, stderr: err.message });
        });
        child.on('close', (code) => {
            const c = code ?? 1;
            onLog(`[Installer] msiexec finished (code ${c}: ${explainMsiexecCode(c)})`);
            if (stderr.trim()) onLog(`[Installer] ${stderr.trim()}`);
            resolve({ code: c, stderr });
        });
    });
}

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function waitForOpenVpn(onLog, attempts = 10, delayMs = 1000) {
    for (let i = 0; i < attempts; i++) {
        const bin = findOpenVpnBinary();
        if (bin) return bin;
        await sleep(delayMs);
    }
    return findOpenVpnBinary();
}

async function installViaOfficialMsi(onLog) {
    const msiName = archMsiName();
    const urls = [
        `https://build.openvpn.net/downloads/releases/latest/${msiName}`,
        'https://swupdate.openvpn.org/community/releases/OpenVPN-2.6.20-I001-amd64.msi',
        'https://swupdate.openvpn.org/community/releases/OpenVPN-2.6.19-I001-amd64.msi',
    ];

    const tmp = path.join(os.tmpdir(), `deus-openvpn-${Date.now()}.msi`);
    let downloaded = false;
    for (const url of urls) {
        try {
            onLog(`[Installer] Downloading official OpenVPN MSI:\n  ${url}`);
            await downloadFile(url, tmp);
            const size = fs.statSync(tmp).size;
            if (size < 1_000_000) {
                onLog(`[Installer] Download looks invalid (${size} bytes) — trying next mirror…`);
                try { fs.unlinkSync(tmp); } catch { /* ignore */ }
                continue;
            }
            onLog(`[Installer] Downloaded ${(size / 1024 / 1024).toFixed(1)} MB → ${tmp}`);
            downloaded = true;
            break;
        } catch (e) {
            onLog(`[Installer] Download failed: ${e.message}`);
        }
    }
    if (!downloaded) return false;

    if (!isWindowsAdmin()) {
        onLog('[Installer] Backend is NOT running as Administrator — will ask for UAC elevation.');
    }

    // 1) Elevated silent install (needs user to click Yes on UAC)
    let r = await runElevatedMsiexec(tmp, true, onLog);
    if (r.code === 0 || r.code === 3010 || Boolean(await waitForOpenVpn(onLog, 5, 800))) {
        try { fs.unlinkSync(tmp); } catch { /* ignore */ }
        return true;
    }

    // 2) Elevated UI install — clearer for users who cancelled UAC or silent failed
    if (r.code === 1223 || r.code === 1602) {
        onLog('[Installer] UAC was cancelled or install aborted — retrying with installer UI…');
    } else {
        onLog('[Installer] Silent elevated install failed — retrying with basic UI (/qb)…');
    }
    r = await runElevatedMsiexec(tmp, false, onLog);
    if (r.code === 0 || r.code === 3010 || Boolean(await waitForOpenVpn(onLog, 8, 1000))) {
        try { fs.unlinkSync(tmp); } catch { /* ignore */ }
        return true;
    }

    // 3) Last resort: open the MSI for a fully manual install (do not block for minutes)
    onLog('[Installer] Opening the MSI for manual install — finish the wizard, then Connect again.');
    try {
        spawn('cmd.exe', ['/c', 'start', '', tmp], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
    } catch (e) {
        onLog(`[Installer] Could not open MSI: ${e.message}`);
        try {
            spawn('cmd.exe', ['/c', 'start', '', urls[0]], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
        } catch { /* ignore */ }
    }

    // Short poll in case the user already had the wizard ready
    const found = await waitForOpenVpn(onLog, 8, 1500);
    if (found) {
        try { fs.unlinkSync(tmp); } catch { /* ignore */ }
        return true;
    }

    // Keep MSI on disk so user can double-click it later
    onLog(`[Installer] MSI saved at: ${tmp}`);
    onLog('[Installer] Complete that installer (Run as admin), then click Connect again.');
    return Boolean(findOpenVpnBinary());
}

async function installViaApt(onLog) {
    if (which('apt-get')) {
        onLog('[Installer] Trying apt-get install openvpn...');
        const r = await runCaptured('sh', ['-c', 'sudo -n apt-get update -qq && sudo -n apt-get install -y openvpn'], {
            onData: (s) => onLog(`[Installer] ${s.trim()}`),
        });
        if (r.code === 0 || findOpenVpnBinary()) return true;
    }
    if (which('dnf')) {
        onLog('[Installer] Trying dnf install openvpn...');
        const r = await runCaptured('sh', ['-c', 'sudo -n dnf install -y openvpn'], {
            onData: (s) => onLog(`[Installer] ${s.trim()}`),
        });
        return r.code === 0 || Boolean(findOpenVpnBinary());
    }
    return false;
}

async function installViaBrew(onLog) {
    const brew = which('brew');
    if (!brew) {
        onLog('[Installer] Homebrew not available — skipping.');
        return false;
    }
    onLog('[Installer] Trying brew install openvpn...');
    const r = await runCaptured(brew, ['install', 'openvpn'], {
        onData: (s) => onLog(`[Installer] ${s.trim()}`),
    });
    return r.code === 0 || Boolean(findOpenVpnBinary());
}

function manualInstallHelp() {
    if (process.platform === 'win32') {
        return [
            '[CRITICAL] OpenVPN still not installed.',
            'A Windows UAC / Administrator approval is required for the TAP/Wintun drivers.',
            'Do this once on the machine:',
            '  1) Approve the UAC prompt when DEUS asks, OR',
            '  2) Run the MSI that was opened / left in your Temp folder as Administrator, OR',
            '  3) Download: https://build.openvpn.net/downloads/releases/latest/openvpn-latest-stable-amd64.msi',
            '  4) After install, click Connect again (restart backend only if PATH was stale).',
            'Optional: set OPENVPN_PATH to the full path of openvpn.exe',
        ].join('\n');
    }
    if (process.platform === 'darwin') {
        return '[CRITICAL] Install OpenVPN: brew install openvpn — then reconnect.';
    }
    return '[CRITICAL] Install OpenVPN: sudo apt install openvpn  (or dnf/yum) — then reconnect.';
}

/**
 * Find OpenVPN or install it using portable fallbacks (not winget-only).
 * @param {(msg: string) => void} onLog
 * @returns {Promise<string>} absolute binary path
 */
async function ensureOpenVpn(onLog = () => {}) {
    let bin = findOpenVpnBinary();
    if (bin) {
        onLog(`[System] Found OpenVPN at: ${bin}`);
        return bin;
    }

    onLog('[CRITICAL ERROR] OpenVPN is not installed (or not discoverable).');
    onLog('[System] Starting portable auto-install (winget → chocolatey → official MSI / package manager)...');

    let installed = false;
    if (process.platform === 'win32') {
        installed = (await installViaWinget(onLog))
            || (await installViaChoco(onLog))
            || (await installViaOfficialMsi(onLog));
    } else if (process.platform === 'darwin') {
        installed = await installViaBrew(onLog);
    } else {
        installed = await installViaApt(onLog);
    }

    bin = findOpenVpnBinary();
    if (bin) {
        onLog(`[System] OpenVPN ready at: ${bin}`);
        return bin;
    }

    const help = manualInstallHelp();
    onLog(help);
    const err = new Error(help);
    err.code = 'OPENVPN_MISSING';
    throw err;
}

module.exports = {
    findOpenVpnBinary,
    ensureOpenVpn,
    manualInstallHelp,
    isWindowsAdmin,
};
