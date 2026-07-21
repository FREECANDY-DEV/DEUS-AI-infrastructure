const os = require('os');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const DEFAULT_SHELL = os.platform() === 'win32' ? 'powershell' : 'bash';

const SHELL_LABELS = {
    default: 'System default',
    powershell: 'PowerShell',
    cmd: 'CMD',
    wsl: 'WSL (Ubuntu/bash)',
    bash: 'Bash',
    gitbash: 'Git Bash',
};

function normalizeShellType(shellType) {
    if (!shellType || shellType === 'default') return DEFAULT_SHELL;
    if (shellType === 'git-bash') return 'gitbash';
    return shellType;
}

function winPathToWsl(winPath) {
    const resolved = path.resolve(winPath);
    const match = resolved.match(/^([A-Za-z]):[\\/](.*)$/);
    if (!match) return resolved.replace(/\\/g, '/');
    const drive = match[1].toLowerCase();
    const rest = match[2].replace(/\\/g, '/');
    return `/mnt/${drive}/${rest}`;
}

function findGitBash() {
    const candidates = [
        process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Git', 'bin', 'bash.exe'),
        process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Git', 'bin', 'bash.exe'),
        'C:\\Program Files\\Git\\bin\\bash.exe',
        'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
    ].filter(Boolean);
    for (const candidate of candidates) {
        try {
            if (fs.existsSync(candidate)) return candidate;
        } catch (_) { /* ignore */ }
    }
    return null;
}

/**
 * Split a command on top-level && / || (ignoring separators inside quotes),
 * returning [{ op: '&&'|'||'|null, cmd }]. op describes how this segment
 * connects to the PREVIOUS one.
 */
function splitOnChainOperators(command) {
    const segments = [];
    let buf = '';
    let quote = null;
    let pendingOp = null;
    for (let i = 0; i < command.length; i++) {
        const c = command[i];
        const next = command[i + 1];
        if (quote) {
            buf += c;
            if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') { quote = c; buf += c; continue; }
        if ((c === '&' && next === '&') || (c === '|' && next === '|')) {
            segments.push({ op: pendingOp, cmd: buf.trim() });
            pendingOp = c === '&' ? '&&' : '||';
            buf = '';
            i++; // skip the second char
            continue;
        }
        buf += c;
    }
    segments.push({ op: pendingOp, cmd: buf.trim() });
    return segments.filter(s => s.cmd.length > 0);
}

/**
 * PowerShell 5.1 has no && / || operators. Rewrite chained commands into
 * nested conditional blocks that preserve the "run only if previous
 * succeeded/failed" semantics:  A && B  ->  A; if ($?) { B }
 */
function translateForPowerShell(command) {
    // Agents often use `start "" "C:\..."` which is invalid in PowerShell (throws ParameterBindingValidationException).
    let cmd = command;
    cmd = cmd.replace(/\bstart\s+""\s+/ig, 'Start-Process ');
    
    if (!/(&&|\|\|)/.test(cmd)) return cmd;
    const segments = splitOnChainOperators(cmd);
    if (segments.length <= 1) return cmd;

    // Build from the end so each operator wraps the remainder.
    let acc = segments[segments.length - 1].cmd;
    for (let i = segments.length - 1; i >= 1; i--) {
        const connector = segments[i].op; // how segment i attaches to i-1
        const prev = segments[i - 1].cmd;
        if (connector === '||') {
            acc = `${prev}; if (-not $?) { ${acc} }`;
        } else {
            // treat && (and any stray operator) as run-on-success
            acc = `${prev}; if ($?) { ${acc} }`;
        }
    }
    return acc;
}

function getAugmentedEnv() {
    let pathVar = process.env.PATH || process.env.Path || '';
    if (os.platform() === 'win32') {
        const userProfile = process.env.USERPROFILE || ('C:\\Users\\' + (process.env.USERNAME || 'emilt'));
        const extraPaths = [
            path.join(userProfile, '.cargo', 'bin'),
            path.join(userProfile, 'AppData', 'Local', 'Programs', 'Python', 'Python311'),
            path.join(userProfile, 'AppData', 'Local', 'Programs', 'Python', 'Python310'),
            path.join(userProfile, 'AppData', 'Local', 'Programs', 'Python', 'Python312'),
            path.join(userProfile, 'AppData', 'Local', 'Programs', 'Python', 'Python39'),
            'C:\\Program Files\\Go\\bin',
            'C:\\Program Files\\Git\\bin',
            'C:\\Program Files\\Git\\cmd',
            'C:\\msys64\\ucrt64\\bin',
            'C:\\msys64\\mingw64\\bin',
            'C:\\Program Files\\dotnet',
        ];
        for (const p of extraPaths) {
            if (!pathVar.toLowerCase().includes(p.toLowerCase())) {
                try {
                    if (fs.existsSync(p)) pathVar = `${p};${pathVar}`;
                } catch (_) {}
            }
        }
    }
    return {
        ...process.env,
        PATH: pathVar,
        Path: pathVar,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        MPLBACKEND: 'TkAgg'
    };
}

function buildShellSpawn(command, cwd, shellType) {
    const platform = os.platform();
    const shell = normalizeShellType(shellType);
    const env = getAugmentedEnv();
    const baseOptions = { cwd, env, windowsHide: platform === 'win32' };

    if (platform === 'win32') {
        switch (shell) {
            case 'cmd':
                return {
                    file: process.env.ComSpec || 'cmd.exe',
                    args: ['/d', '/s', '/c', command],
                    options: baseOptions,
                };
            case 'wsl': {
                const wslCwd = winPathToWsl(cwd);
                const wrapped = `cd ${JSON.stringify(wslCwd)} && ${command}`;
                return {
                    file: 'wsl.exe',
                    args: ['bash', '-lc', wrapped],
                    options: { env, windowsHide: true },
                };
            }
            case 'bash':
            case 'gitbash': {
                const bashExe = findGitBash() || 'bash.exe';
                return {
                    file: bashExe,
                    args: ['-lc', command],
                    options: baseOptions,
                };
            }
            case 'powershell':
            default:
                return {
                    file: process.env.SystemRoot
                        ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
                        : 'powershell.exe',
                    // PowerShell 5.1 rejects && / || — translate to conditional blocks.
                    args: ['-ExecutionPolicy', 'Bypass', '-NoProfile', '-NonInteractive', '-Command', translateForPowerShell(command)],
                    options: baseOptions,
                };
        }
    }

    return {
        file: '/bin/bash',
        args: ['-lc', command],
        options: { cwd, env },
    };
}

function spawnShellCommand(command, cwd, shellType) {
    const { file, args, options } = buildShellSpawn(command, cwd, shellType);
    return spawn(file, args, options);
}

module.exports = {
    DEFAULT_SHELL,
    SHELL_LABELS,
    normalizeShellType,
    buildShellSpawn,
    spawnShellCommand,
    translateForPowerShell,
    splitOnChainOperators,
};
