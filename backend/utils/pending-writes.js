const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');

/** @type {Map<string, object>} */
const pendingWrites = new Map();
/** @type {Map<string, { targetPath: string, originalContent: string|null, existed: boolean }>} */
const writeBackups = new Map();

function broadcast(type, payload) {
    if (global.broadcastTaskWebSocket) {
        global.broadcastTaskWebSocket(type, payload);
    }
}

function pendingDirFor(targetPath) {
    return path.join(path.dirname(targetPath), '.deus-pending');
}

function publicPending(p) {
    if (!p) return null;
    return {
        id: p.id,
        chatId: p.chatId,
        path: p.relPath || p.targetPath,
        targetPath: p.targetPath,
        tempPath: p.tempPath,
        content: p.content,
        existed: p.existed,
        status: p.status,
        createdAt: p.createdAt,
    };
}

async function backupBeforeWrite(callId, targetPath) {
    const id = String(callId);
    let existed = false;
    let originalContent = null;
    try {
        originalContent = await fs.readFile(targetPath, 'utf8');
        existed = true;
    } catch (_) {
        existed = false;
        originalContent = null;
    }
    writeBackups.set(id, { targetPath, originalContent, existed });
    return writeBackups.get(id);
}

async function revertTarget(targetPath, backup) {
    if (!backup) {
        try { await fs.unlink(targetPath); } catch (_) {}
        return;
    }
    if (backup.existed && backup.originalContent != null) {
        await fs.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.writeFile(targetPath, backup.originalContent, 'utf8');
    } else {
        try { await fs.unlink(targetPath); } catch (_) {}
    }
}

async function stagePendingWrite({
    id,
    chatId,
    targetPath,
    relPath,
    content,
    backup,
}) {
    const pendingId = String(id || `pw-${Date.now()}`);
    const dir = pendingDirFor(targetPath);
    await fs.mkdir(dir, { recursive: true });
    const tempPath = path.join(dir, `${pendingId.replace(/[^\w.-]+/g, '_')}.pending`);
    const text = content == null ? '' : String(content);
    await fs.writeFile(tempPath, text, 'utf8');

    // Ensure real path is not left with unapproved content
    await revertTarget(targetPath, backup || writeBackups.get(pendingId) || {
        existed: false,
        originalContent: null,
    });

    const entry = {
        id: pendingId,
        chatId: chatId || null,
        targetPath,
        relPath: relPath || targetPath,
        tempPath,
        content: text,
        originalContent: backup ? backup.originalContent : null,
        existed: backup ? !!backup.existed : false,
        status: 'pending',
        createdAt: new Date().toISOString(),
    };
    pendingWrites.set(pendingId, entry);
    writeBackups.delete(pendingId);

    broadcast('pending-write', publicPending(entry));
    return entry;
}

async function updatePendingContent(id, content) {
    const entry = pendingWrites.get(String(id));
    if (!entry) return { ok: false, error: 'Pending write not found' };
    entry.content = content == null ? '' : String(content);
    await fs.writeFile(entry.tempPath, entry.content, 'utf8');
    broadcast('pending-write', publicPending(entry));
    return { ok: true, pending: publicPending(entry) };
}

async function approvePendingWrite(id) {
    const entry = pendingWrites.get(String(id));
    if (!entry) return { ok: false, error: 'Pending write not found' };
    await fs.mkdir(path.dirname(entry.targetPath), { recursive: true });
    await fs.writeFile(entry.targetPath, entry.content, 'utf8');
    try { await fs.unlink(entry.tempPath); } catch (_) {}
    pendingWrites.delete(String(id));
    broadcast('pending-write-resolved', { id: entry.id, status: 'approved', path: entry.relPath, targetPath: entry.targetPath });
    return { ok: true, path: entry.targetPath };
}

async function rejectPendingWrite(id) {
    const entry = pendingWrites.get(String(id));
    if (!entry) return { ok: false, error: 'Pending write not found' };
    // Target already reverted at stage time; just drop temp
    try { await fs.unlink(entry.tempPath); } catch (_) {}
    await revertTarget(entry.targetPath, {
        existed: entry.existed,
        originalContent: entry.originalContent,
    });
    pendingWrites.delete(String(id));
    broadcast('pending-write-resolved', { id: entry.id, status: 'rejected', path: entry.relPath, targetPath: entry.targetPath });
    return { ok: true };
}

function listPending(chatId = null) {
    const all = [...pendingWrites.values()].map(publicPending);
    if (!chatId) return all;
    return all.filter(p => String(p.chatId || '') === String(chatId));
}

function getPending(id) {
    return publicPending(pendingWrites.get(String(id)));
}

function isWriteToolName(name) {
    const n = String(name || '').toLowerCase();
    return (
        n === 'write' ||
        n === 'write_file' ||
        n === 'write_to_file' ||
        n === 'replace_file_content' ||
        n === 'multi_replace_file_content'
    );
}

function extractWriteArgs(args) {
    let a = args;
    if (typeof a === 'string') {
        try { a = JSON.parse(a); } catch (_) { a = {}; }
    }
    if (!a || typeof a !== 'object') a = {};
    const relPath = a.path || a.TargetFile || a.file || '';
    const content = a.fileText ?? a.content ?? a.CodeContent ?? a.ReplacementContent ?? '';
    return { relPath, content, raw: a };
}

/**
 * Cursor SDK write tools: backup on running, capture+revert on completed.
 */
async function handleCursorWriteEvent(event, { chatId, cwd } = {}) {
    if (!event || event.type !== 'tool_call') return null;
    if (!isWriteToolName(event.name)) return null;

    const callId = String(event.call_id || event.callId || event.id || `write-${Date.now()}`);
    const status = String(event.status || '').toLowerCase();
    const { relPath, content } = extractWriteArgs(event.args);
    if (!relPath) return null;

    const targetPath = path.isAbsolute(relPath)
        ? path.resolve(relPath)
        : path.resolve(cwd || process.cwd(), relPath);

    if (status === 'running' || status === 'in_progress' || status === '') {
        await backupBeforeWrite(callId, targetPath);
        return { phase: 'backup', id: callId };
    }

    if (status === 'completed' || status === 'error' || status === 'cancelled') {
        const backup = writeBackups.get(callId) || await backupBeforeWrite(callId, targetPath);
        let proposed = content;
        if (!proposed) {
            try { proposed = await fs.readFile(targetPath, 'utf8'); } catch (_) { proposed = ''; }
        }
        // If Cursor wrote to disk, pull that as proposed then revert
        try {
            const onDisk = await fs.readFile(targetPath, 'utf8');
            if (onDisk && (!proposed || onDisk.length >= String(proposed).length * 0.5)) {
                proposed = onDisk;
            }
        } catch (_) {}

        if (status === 'cancelled' || status === 'error') {
            await revertTarget(targetPath, backup);
            writeBackups.delete(callId);
            return { phase: 'cancelled', id: callId };
        }

        const entry = await stagePendingWrite({
            id: callId,
            chatId,
            targetPath,
            relPath,
            content: proposed,
            backup,
        });
        return { phase: 'staged', pending: publicPending(entry) };
    }

    return null;
}

module.exports = {
    stagePendingWrite,
    updatePendingContent,
    approvePendingWrite,
    rejectPendingWrite,
    listPending,
    getPending,
    backupBeforeWrite,
    handleCursorWriteEvent,
    isWriteToolName,
    extractWriteArgs,
    publicPending,
};
