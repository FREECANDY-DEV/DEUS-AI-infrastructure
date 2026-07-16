/** Strip ANSI/CSI escape sequences and orphaned color codes from terminal text. */
export const stripAnsi = (text) => {
    if (typeof text !== 'string') return text;
    return text
        .replace(/\u001b\][^\u0007]*(?:\u0007|\u001b\\)/g, '')
        .replace(/[\u001b\x1b]\[[0-9;?]*[ -/]*[@-~]/g, '')
        .replace(/\u001b[@-_]/g, '')
        .replace(/\[+[0-9;]*m/g, '')
        .replace(/\u001b/g, '')
        .replace(/\x1b/g, '');
};

const parseExitCode = (text) => {
    const m = String(text || '').match(/\[Exit code:\s*(-?\d+)\]/);
    return m ? parseInt(m[1], 10) : null;
};

/** Format terminal output for chat UI: clean ANSI, truncate long/pyramid output, surface errors. */
export const formatTerminalDisplay = (text, options = {}) => {
    if (text == null) return '';
    if (typeof text !== 'string') return String(text);

    const maxLines = options.maxLines ?? 24;
    const maxChars = options.maxChars ?? 1800;

    let cleaned = stripAnsi(text);
    cleaned = cleaned.replace(/\[(TERMINAL_ERROR|MISSING_DEPENDENCY_DETECTED|COMMAND_FAILED)\]/g, '').trim();

    const exitCode = parseExitCode(text);
    const failed = exitCode != null && exitCode !== 0;

    const lines = cleaned.split(/\r?\n/);
    const meaningful = lines.filter(l => {
        const t = l.trim();
        if (!t) return false;
        if (/^[\s*\/\\|_\-\[\]()]+$/.test(t)) return false;
        return true;
    });

    let body = meaningful.length > 0 ? meaningful.join('\n') : cleaned;
    body = body.replace(/\n\n\[Exit code:[^\]]+\]\s*$/, '').trim();

    let truncated = false;
    const bodyLines = body.split(/\r?\n/);
    if (bodyLines.length > maxLines) {
        body = bodyLines.slice(0, maxLines).join('\n');
        truncated = true;
    }
    if (body.length > maxChars) {
        body = body.slice(0, maxChars);
        truncated = true;
    }

    const parts = [];
    if (failed) {
        parts.push(`⚠ Command failed (exit code ${exitCode})`);
    }
    if (body) parts.push(body);
    if (truncated) {
        parts.push(`… (output truncated — open Terminal Output for full log)`);
    }
    if (!body && failed) {
        parts.push('No readable output. The command likely failed before producing text (e.g. missing executable).');
    }

    return parts.join('\n\n').trim() || 'No output.';
};

/** Clean tool-result lines embedded in assistant message content. */
export const cleanToolResultInContent = (content) => {
    if (!content || typeof content !== 'string') return content || '';
    return content.replace(/^✓ run_terminal_command:\s*.+$/gm, (line) => {
        const payload = line.replace(/^✓ run_terminal_command:\s*/, '');
        const formatted = formatTerminalDisplay(payload, { maxLines: 6, maxChars: 300 });
        return `✓ run_terminal_command: ${formatted.replace(/\n/g, ' ')}`;
    });
};
