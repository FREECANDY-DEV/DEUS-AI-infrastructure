const { execSync } = require('child_process');

/** Force-kill a PID and its entire tree (Windows + Unix). */
function forceKillPid(pid) {
    const n = Number(pid);
    if (!Number.isFinite(n) || n <= 0) return false;
    try {
        if (process.platform === 'win32') {
            execSync(`taskkill /PID ${n} /T /F`, { stdio: 'ignore', windowsHide: true });
        } else {
            try { process.kill(-n, 'SIGKILL'); } catch (_) { process.kill(n, 'SIGKILL'); }
        }
        return true;
    } catch (_) {
        return false;
    }
}

/**
 * Kill OS processes whose command line contains any of the needles.
 * Used as a last resort when tracked PIDs are wrong/stale (Start-Process orphans).
 */
function forceKillByCommandNeedles(needles) {
    const list = (needles || []).map(n => String(n || '').trim()).filter(n => n.length >= 3);
    if (!list.length) return [];
    const killed = [];
    if (process.platform !== 'win32') {
        for (const n of list) {
            try {
                execSync(`pkill -9 -f ${JSON.stringify(n)} || true`, { stdio: 'ignore', shell: '/bin/bash' });
                killed.push(n);
            } catch (_) {}
        }
        return killed;
    }
    for (const needle of list) {
        const safe = needle.replace(/'/g, "''");
        const script =
            `$n='${safe}';` +
            `Get-CimInstance Win32_Process | Where-Object { ` +
            `$_.CommandLine -and ($_.CommandLine -like ('*'+$n+'*')) -and ` +
            `$_.Name -notmatch '^(powershell|pwsh|cmd|conhost|SearchHost|node)\\.exe$' ` +
            `} | ForEach-Object { ` +
            `try { taskkill /PID $_.ProcessId /T /F 2>$null | Out-Null; $_.ProcessId } catch {} ` +
            `}`;
        try {
            const out = execSync(
                'powershell -NoProfile -ExecutionPolicy Bypass -Command ' + JSON.stringify(script),
                { encoding: 'utf8', timeout: 8000, windowsHide: true }
            );
            for (const line of out.split(/\r?\n/)) {
                const pid = parseInt(line.trim(), 10);
                if (pid > 0) killed.push(pid);
            }
        } catch (_) {}
    }
    return killed;
}

module.exports = { forceKillPid, forceKillByCommandNeedles };
