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

function buildShellSpawn(command, cwd, shellType) {
    const platform = os.platform();
    const shell = normalizeShellType(shellType);
    const env = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };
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
                    args: ['-ExecutionPolicy', 'Bypass', '-NoProfile', '-NonInteractive', '-Command', command],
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
};
