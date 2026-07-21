/** Strip ANSI/CSI escape sequences and orphaned color codes from terminal text. */
const stripAnsi = (text) => {
    if (typeof text !== 'string') return text;
    return text
        .replace(/\u001b\][^\u0007]*(?:\u0007|\u001b\\)/g, '')
        .replace(/[\u001b\x1b]\[[0-9;?]*[ -/]*[@-~]/g, '')
        .replace(/\u001b[@-_]/g, '')
        .replace(/\[+[0-9;]*m/g, '')
        .replace(/\u001b/g, '')
        .replace(/\x1b/g, '');
};

const isMostlyAnsiArt = (text) => {
    const lines = String(text || '').split(/\r?\n/).filter(l => l.trim());
    if (lines.length === 0) return false;
    const meaningful = lines.filter(l => /[a-zA-Z]{4,}|error|not found|failed|exception/i.test(l));
    return meaningful.length === 0 && lines.length >= 3;
};

const extractMeaningfulLines = (text) => {
    const lines = String(text || '').split(/\r?\n/);
    const meaningful = lines.filter(l => {
        const t = l.trim();
        if (!t) return false;
        if (/^[\s*\/\\|_\-\[\]()]+$/.test(t)) return false;
        if (/^[0-9;]*m/.test(t)) return false;
        return /[a-zA-Z]{3,}|error|not found|failed|exception|ENOENT|ModuleNotFound/i.test(t);
    });
    return meaningful.join('\n').trim();
};

/** Detect missing deps / command failures from terminal output. */
const analyzeTerminalFailure = (output, exitCode, command) => {
    const text = stripAnsi(String(output || ''));
    const suggestions = [];
    const cmd = String(command || '').trim();
    const cmdBase = cmd.split(/\s+/)[0]?.toLowerCase().replace(/\.exe$/, '') || '';

    const pyMod = text.match(/ModuleNotFoundError:\s*No module named ['"]([^'"]+)['"]/i);
    if (pyMod && (exitCode !== 0 && exitCode !== null && exitCode !== undefined)) {
        const modName = pyMod[1];
        const isSatisfied = new RegExp(`Requirement already satisfied:\\s*${modName}\\b`, 'i').test(text)
            || new RegExp(`Successfully installed.*${modName}\\b`, 'i').test(text);
        if (!isSatisfied) {
            suggestions.push(`pip install ${modName}`);
        }
    }

    const pyPkg = text.match(/No module named ['"]([^'"]+)['"]/i);
    if (!pyMod && pyPkg && (exitCode !== 0 && exitCode !== null && exitCode !== undefined)) {
        const pkgName = pyPkg[1];
        const isSatisfied = new RegExp(`Requirement already satisfied:\\s*${pkgName}\\b`, 'i').test(text);
        if (!isSatisfied) {
            suggestions.push(`pip install ${pkgName}`);
        }
    }

    const pythonMissing = /python was not found|install from the microsoft store|app execution aliases/i.test(text)
        || /python3?.*is not recognized|'python3?' is not recognized|python3?: command not found/i.test(text)
        || (cmdBase === 'python' || cmdBase === 'python3') && exitCode === 9009;

    if (pythonMissing) {
        suggestions.push('winget install Python.Python.3.12');
        suggestions.push('Or try: py -3 hello.py (Windows Python launcher)');
        suggestions.push('Or install from https://www.python.org/downloads/');
    }

    if (/pip.*is not recognized|pip: command not found|'pip' is not recognized/i.test(text)) {
        suggestions.push('python -m pip install --upgrade pip (after Python is installed)');
    }

    const npmMod = text.match(/Cannot find module ['"]([^'"]+)['"]/);
    if (npmMod) {
        const mod = npmMod[1];
        if (mod.startsWith('.') || mod.startsWith('/')) {
            suggestions.push('npm install (install project dependencies)');
        } else {
            suggestions.push(`npm install ${mod}`);
        }
    }
    if (/npm ERR! code ENOENT|npm: command not found|npm.*is not recognized|'npm' is not recognized/i.test(text)) {
        suggestions.push('Install Node.js from https://nodejs.org/ (includes npm)');
    }
    if (/npx.*is not recognized|npx: command not found/i.test(text)) {
        suggestions.push('Install Node.js from https://nodejs.org/ (includes npx)');
    }

    if (/node.*is not recognized|node: command not found|'node' is not recognized/i.test(text)) {
        suggestions.push('Install Node.js from https://nodejs.org/');
    }

    const spawnEnoent = text.match(/spawn\s+(\S+)\s+ENOENT/i);
    if (spawnEnoent) suggestions.push(`Install or add "${spawnEnoent[1]}" to PATH`);

    const winCmd = text.match(/'([^']+)' is not recognized as an internal or external command/i);
    if (winCmd && !suggestions.some(s => s.includes(winCmd[1]))) {
        const exe = winCmd[1];
        suggestions.push(`Install or add "${exe}" to PATH`);
        if (/^python3?$/i.test(exe) && !pythonMissing) {
            suggestions.push('winget install Python.Python.3.12');
        }
    }

    if (/command not found/i.test(text) && suggestions.length === 0) {
        const notFound = text.match(/(?:^|\s)(\S+):\s*command not found/i);
        if (notFound) suggestions.push(`Install "${notFound[1]}" or add it to PATH`);
    }

    if (/cargo: command not found|cargo.*is not recognized/i.test(text)) {
        suggestions.push('Install Rust via https://rustup.rs/ (provides cargo)');
    }
    if (/go: command not found|go.*is not recognized/i.test(text)) {
        suggestions.push('Install Go from https://go.dev/');
    }

    const failed = exitCode !== 0 && exitCode !== null && exitCode !== undefined;

    return {
        failed,
        exitCode,
        command: cmd,
        errorSummary: extractMeaningfulLines(text) || (failed ? 'Command failed' : ''),
        suggestions: [...new Set(suggestions)]
    };
};

const formatTerminalResult = (output, exitCode, command) => {
    let cleaned = stripAnsi(String(output || '')).trim();
    const analysis = analyzeTerminalFailure(cleaned, exitCode, command);

    if (!cleaned) {
        cleaned = exitCode === 0
            ? 'Command executed successfully with no output.'
            : 'Command failed with no output.';
    } else if (analysis.failed && isMostlyAnsiArt(cleaned)) {
        const meaningful = extractMeaningfulLines(cleaned);
        cleaned = meaningful || 'Command produced no readable output (likely failed before execution).';
    }

    let result = cleaned;

    if (exitCode !== 0 && exitCode !== null && exitCode !== undefined) {
        result += `\n\n[Exit code: ${exitCode}]`;
    }

    if (analysis.failed) {
        result += '\n\n[TERMINAL_ERROR]';
    }

    if (exitCode === 0) {
        if (/Requirement already satisfied|Successfully installed/i.test(cleaned)) {
            result += '\n\n[SUCCESS]: Dependencies satisfied. Do NOT re-run pip install or re-install packages.';
        } else {
            result += '\n\n[SUCCESS]: Command completed with exit code 0.';
        }
    }

    if (analysis.suggestions.length > 0) {
        result += '\n[MISSING_DEPENDENCY_DETECTED]';
        result += '\nThe command failed likely due to a missing tool, runtime, or package.';
        result += '\nSuggested install commands (propose run_terminal_command for user approval):';
        for (const s of analysis.suggestions) {
            result += `\n  - ${s}`;
        }
        result += '\nExplain the failure clearly to the user and propose the appropriate install command via run_terminal_command.';
        result += '\nAfter a successful install, retry the original command.';
    } else if (analysis.failed) {
        result += '\n[COMMAND_FAILED] The command exited with a non-zero status.';
        if (analysis.errorSummary) {
            result += ` Error: ${analysis.errorSummary.split('\n')[0]}`;
        }
        result += ' If dependencies are missing, propose an install command via run_terminal_command.';
    }

    return result;
};

/** Short summary for assistant message content — never embed raw ANSI output. */
const formatTerminalSummaryForChat = (result, command) => {
    const text = String(result || '');
    const exitMatch = text.match(/\[Exit code:\s*(-?\d+)\]/);
    const exitCode = exitMatch ? parseInt(exitMatch[1], 10) : null;
    const rawOutput = text.split(/\n\n\[Exit code:/)[0];
    const analysis = analyzeTerminalFailure(rawOutput, exitCode, command);

    if (analysis.suggestions.length > 0) {
        const hint = analysis.suggestions[0];
        const codeStr = exitCode != null ? ` (exit ${exitCode})` : '';
        return `Failed${codeStr} — missing dependency. ${analysis.errorSummary || 'Required tool not installed.'} Suggested fix: ${hint}`;
    }

    if (analysis.failed) {
        const codeStr = exitCode != null ? ` (exit ${exitCode})` : '';
        const summary = analysis.errorSummary || stripAnsi(rawOutput).split('\n').find(l => l.trim()) || 'Command failed';
        const short = summary.length > 120 ? summary.slice(0, 120) + '…' : summary;
        return `Failed${codeStr}: ${short}`;
    }

    const cleaned = stripAnsi(rawOutput).trim();
    if (!cleaned) return 'Completed with no output.';

    const lines = cleaned.split(/\r?\n/).filter(l => l.trim());
    if (lines.length <= 8 && cleaned.length <= 400) {
        return cleaned;
    }
    const preview = lines.slice(0, 8).join('\n');
    return `${preview}\n… (${lines.length - 8} more lines, ${cleaned.length} chars total)`;
};

module.exports = {
    stripAnsi,
    analyzeTerminalFailure,
    formatTerminalResult,
    formatTerminalSummaryForChat,
    isMostlyAnsiArt,
    extractMeaningfulLines,
};
