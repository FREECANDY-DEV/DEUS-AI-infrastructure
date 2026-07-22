const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');

/** @type {Map<string, object>} */
const pendingWrites = new Map();
/** @type {Map<string, { targetPath: string, originalContent: string|null, existed: boolean }>} */
const writeBackups = new Map();

// ── Durable index ──────────────────────────────────────────────────────────
// The in-memory Map above is wiped on every server restart. The approval cards,
// however, live in persisted chat history — so after a restart the client would
// approve writes the backend no longer remembers (404 "Pending write not found").
// We mirror the Map to a JSON sidecar and rehydrate it at startup so approvals
// survive restarts.
const INDEX_PATH = path.join(__dirname, '..', 'data', 'pending-writes.json');
// Drop rehydrated entries older than this so the index cannot grow unbounded
// when writes are neither approved nor rejected.
const HYDRATE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function persistIndex() {
    try {
        fsSync.mkdirSync(path.dirname(INDEX_PATH), { recursive: true });
        const entries = [...pendingWrites.values()].filter((p) => p && p.status === 'pending');
        const tmp = INDEX_PATH + '.tmp';
        fsSync.writeFileSync(tmp, JSON.stringify(entries), 'utf8');
        fsSync.renameSync(tmp, INDEX_PATH);
    } catch (e) {
        console.warn('[pending-writes] failed to persist index:', e.message);
    }
}

function hydrateFromDisk() {
    let raw;
    try {
        raw = fsSync.readFileSync(INDEX_PATH, 'utf8');
    } catch (_) {
        return; // no index yet — first run or nothing pending
    }
    let entries;
    try {
        entries = JSON.parse(raw);
    } catch (e) {
        console.warn('[pending-writes] index is corrupt, ignoring:', e.message);
        return;
    }
    if (!Array.isArray(entries)) return;
    const now = Date.now();
    let restored = 0;
    for (const entry of entries) {
        if (!entry || !entry.id || !entry.targetPath) continue;
        if (entry.status && entry.status !== 'pending') continue;
        const age = now - Date.parse(entry.createdAt || '') || 0;
        if (Number.isFinite(age) && age > HYDRATE_TTL_MS) continue;
        // Recover proposed content from the temp file if the index copy was empty.
        if ((entry.content == null || entry.content === '') && entry.tempPath && !entry.deleteRequested) {
            try { entry.content = fsSync.readFileSync(entry.tempPath, 'utf8'); } catch (_) {}
        }
        pendingWrites.set(String(entry.id), { ...entry, status: 'pending' });
        restored++;
    }
    if (restored) console.log(`[pending-writes] rehydrated ${restored} pending write(s) from disk`);
}

hydrateFromDisk();

// Cursor may merge two ids (call_id + fc_ id) for one tool call, joined by a newline.
// Keep only the first canonical segment so staged ids stay URL-safe and match the display id.
const canonId = (x) => String(x ?? '').split('\n')[0].trim();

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
        originalContent: p.originalContent != null ? p.originalContent : null,
        existed: p.existed,
        deleteRequested: !!p.deleteRequested,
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

function hasPendingForPath(targetPath) {
    const norm = path.resolve(String(targetPath || ''));
    for (const p of pendingWrites.values()) {
        if (p.status === 'pending' && path.resolve(p.targetPath) === norm) return true;
    }
    return false;
}

async function stagePendingWrite({
    id,
    chatId,
    targetPath,
    relPath,
    content,
    backup,
    deleteRequested = false,
}) {
    const pendingId = String(id || `pw-${Date.now()}`);
    const dir = pendingDirFor(targetPath);
    await fs.mkdir(dir, { recursive: true });
    const tempPath = path.join(dir, `${pendingId.replace(/[^\w.-]+/g, '_')}.pending`);
    const text = deleteRequested ? '' : (content == null ? '' : String(content));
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
        deleteRequested: !!deleteRequested,
        status: 'pending',
        createdAt: new Date().toISOString(),
    };
    pendingWrites.set(pendingId, entry);
    writeBackups.delete(pendingId);
    persistIndex();

    broadcast('pending-write', publicPending(entry));
    return entry;
}

async function updatePendingContent(id, content) {
    const entry = pendingWrites.get(String(id));
    if (!entry) return { ok: false, error: 'Pending write not found' };
    if (entry.deleteRequested) {
        return { ok: false, error: 'Cannot edit content of a pending delete' };
    }
    entry.content = content == null ? '' : String(content);
    await fs.writeFile(entry.tempPath, entry.content, 'utf8');
    persistIndex();
    broadcast('pending-write', publicPending(entry));
    return { ok: true, pending: publicPending(entry) };
}

async function approvePendingWrite(id) {
    const entry = pendingWrites.get(String(id));
    if (!entry) return { ok: false, error: 'Pending write not found' };
    if (entry.deleteRequested) {
        try { await fs.unlink(entry.targetPath); } catch (_) {}
    } else {
        // Prefer in-memory content; fall back to temp file if memory was emptied by a bad client update
        let text = entry.content == null ? '' : String(entry.content);
        if (!text && entry.tempPath) {
            try {
                const fromTemp = await fs.readFile(entry.tempPath, 'utf8');
                if (fromTemp) {
                    text = fromTemp;
                    entry.content = fromTemp;
                }
            } catch (_) { /* ignore */ }
        }
        await fs.mkdir(path.dirname(entry.targetPath), { recursive: true });
        await fs.writeFile(entry.targetPath, text, 'utf8');
    }
    try { await fs.unlink(entry.tempPath); } catch (_) {}
    pendingWrites.delete(String(id));
    persistIndex();
    broadcast('pending-write-resolved', {
        id: entry.id,
        status: 'approved',
        path: entry.relPath,
        targetPath: entry.targetPath,
        deleteRequested: !!entry.deleteRequested,
    });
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
    persistIndex();
    broadcast('pending-write-resolved', {
        id: entry.id,
        status: 'rejected',
        path: entry.relPath,
        targetPath: entry.targetPath,
    });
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

/** Find a pending write by absolute or relative target path (optional chat filter). */
function findPendingByPath(targetPath, chatId = null) {
    const norm = path.resolve(String(targetPath || ''));
    if (!norm) return null;
    for (const p of pendingWrites.values()) {
        if (p.status !== 'pending') continue;
        if (chatId && String(p.chatId || '') !== String(chatId)) continue;
        if (path.resolve(p.targetPath) === norm) return publicPending(p);
    }
    // Fallback: match by normalized relPath / basename when callers pass workspace-relative paths
    const want = String(targetPath || '').replace(/\\/g, '/').toLowerCase();
    if (!want) return null;
    for (const p of pendingWrites.values()) {
        if (p.status !== 'pending') continue;
        if (chatId && String(p.chatId || '') !== String(chatId)) continue;
        const rel = String(p.relPath || '').replace(/\\/g, '/').toLowerCase();
        const tgt = String(p.targetPath || '').replace(/\\/g, '/').toLowerCase();
        if (rel && (rel === want || rel.endsWith('/' + want) || want.endsWith('/' + rel))) {
            return publicPending(p);
        }
        if (tgt && (tgt === want || tgt.endsWith('/' + want) || want.endsWith('/' + tgt))) {
            return publicPending(p);
        }
    }
    // Last resort: unambiguous basename match within the chat (handles corrupted/duplicated
    // absolute paths and relative-vs-absolute mismatches, e.g. C:/Users/USER/USER/...).
    const wantBase = want.split('/').pop();
    if (wantBase) {
        const matches = [];
        for (const p of pendingWrites.values()) {
            if (p.status !== 'pending') continue;
            if (chatId && String(p.chatId || '') !== String(chatId)) continue;
            const base = String(p.targetPath || p.relPath || '').replace(/\\/g, '/').toLowerCase().split('/').pop();
            if (base && base === wantBase) matches.push(p);
        }
        if (matches.length === 1) return publicPending(matches[0]);
    }
    return null;
}

/** Pending creates (not yet on disk) whose parent directory is dirAbs. */
function listPendingCreatesInDir(dirAbs, chatId = null) {
    const dirNorm = path.resolve(String(dirAbs || ''));
    const out = [];
    for (const p of pendingWrites.values()) {
        if (p.status !== 'pending' || p.deleteRequested) continue;
        if (chatId && String(p.chatId || '') !== String(chatId)) continue;
        // Only virtualize brand-new files (edits already exist on disk)
        if (p.existed) continue;
        if (path.resolve(path.dirname(p.targetPath)) !== dirNorm) continue;
        out.push(publicPending(p));
    }
    return out;
}

/**
 * Pending writes under dirAbs (any depth). Used to paint folders green/red
 * and to inject virtual intermediate folders for nested creates.
 */
function listPendingUnderDir(dirAbs, chatId = null) {
    const dirNorm = path.resolve(String(dirAbs || ''));
    const out = [];
    for (const p of pendingWrites.values()) {
        if (p.status !== 'pending' || p.deleteRequested) continue;
        if (chatId && String(p.chatId || '') !== String(chatId)) continue;
        const target = path.resolve(p.targetPath);
        if (target === dirNorm) continue;
        const rel = path.relative(dirNorm, target);
        if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) continue;
        out.push({
            ...publicPending(p),
            _relFromDir: rel.replace(/\\/g, '/'),
        });
    }
    return out;
}

function normalizeToolName(name) {
    return String(name || '')
        .toLowerCase()
        .replace(/toolcall$/i, '')
        .replace(/[^a-z0-9_]/g, '');
}

function isWriteToolName(name) {
    const n = normalizeToolName(name);
    if (!n) return false;
    if (n === 'write' || n === 'edit' || n === 'delete') return true;
    if (n === 'write_file' || n === 'write_to_file') return true;
    if (n === 'replace_file_content' || n === 'multi_replace_file_content') return true;
    if (n === 'strreplace' || n === 'applypatch' || n === 'apply_patch') return true;
    // Fuzzy: write/edit/delete file tools from Cursor / other agents
    if (n.includes('write') && !n.includes('cache')) return true;
    if (n.includes('edit') && (n.includes('file') || n === 'edit')) return true;
    if (n.includes('delete') && n.includes('file')) return true;
    return false;
}

function unwrapArgs(args) {
    let a = args;
    if (typeof a === 'string') {
        try { a = JSON.parse(a); } catch (_) { a = {}; }
    }
    if (!a || typeof a !== 'object') return {};
    // Nested shapes: { write: { args: {...} } } or { args: {...} }
    if (a.args && typeof a.args === 'object') a = { ...a, ...a.args };
    for (const key of ['write', 'edit', 'delete', 'writeToolCall', 'editToolCall', 'deleteToolCall']) {
        if (a[key] && typeof a[key] === 'object') {
            const inner = a[key].args && typeof a[key].args === 'object' ? a[key].args : a[key];
            a = { ...a, ...inner };
        }
    }
    return a;
}

function extractWriteArgs(args, result) {
    const a = unwrapArgs(args);
    let relPath = a.path || a.TargetFile || a.file || a.file_path || a.filePath || '';
    let content = a.fileText ?? a.contents ?? a.content ?? a.CodeContent ?? a.ReplacementContent ?? a.new_string ?? a.newString ?? null;
    let deleteRequested = false;

    let r = result;
    if (typeof r === 'string') {
        try { r = JSON.parse(r); } catch (_) { r = null; }
    }
    if (r && typeof r === 'object') {
        const val = r.value && typeof r.value === 'object' ? r.value : r;
        if (!relPath) relPath = val.path || val.TargetFile || val.file || '';
        if (content == null || content === '') {
            content = val.fileContentAfterWrite ?? val.content ?? val.fileText ?? content;
        }
        if (r.diffString || val.diffString) {
            // edit tool — content usually already on disk; leave null so caller reads disk
        }
    }

    if (content == null) content = '';
    return { relPath, content, deleteRequested, raw: a };
}

function getEventToolName(event) {
    if (!event) return '';
    if (event.name) return String(event.name);
    if (event.tool && event.tool.name) return String(event.tool.name);
    if (event.tool_call && typeof event.tool_call === 'object') {
        const keys = Object.keys(event.tool_call);
        if (keys[0]) return keys[0].replace(/ToolCall$/i, '');
    }
    return '';
}

function getEventArgs(event) {
    if (!event) return {};
    if (event.args != null) return event.args;
    if (event.tool_call && typeof event.tool_call === 'object') {
        const keys = Object.keys(event.tool_call);
        const first = keys[0] ? event.tool_call[keys[0]] : null;
        if (first?.args) return first.args;
        if (first && typeof first === 'object') return first;
    }
    return {};
}

/**
 * Cursor SDK write/edit/delete tools: backup on running, capture+revert on completed.
 */
async function handleCursorWriteEvent(event, { chatId, cwd } = {}) {
    if (!event || event.type !== 'tool_call') return null;
    const toolName = getEventToolName(event);
    if (!isWriteToolName(toolName)) return null;

    const callId = canonId(event.call_id || event.callId || event.id) || `write-${Date.now()}`;
    const status = String(event.status || '').toLowerCase();
    const n = normalizeToolName(toolName);
    const isDelete = n === 'delete' || (n.includes('delete') && n.includes('file'));

    const { relPath, content } = extractWriteArgs(getEventArgs(event), event.result);
    let targetPath = null;
    if (relPath) {
        targetPath = path.isAbsolute(relPath)
            ? path.resolve(relPath)
            : path.resolve(cwd || process.cwd(), relPath);
    } else if (writeBackups.has(callId)) {
        targetPath = writeBackups.get(callId).targetPath;
    }
    if (!targetPath) {
        console.warn('[pending-writes] write tool without path:', toolName, status, callId);
        return null;
    }

    const displayRel = relPath || path.relative(cwd || process.cwd(), targetPath) || targetPath;

    if (status === 'running' || status === 'in_progress' || status === '') {
        await backupBeforeWrite(callId, targetPath);
        return { phase: 'backup', id: callId, path: displayRel };
    }

    if (status === 'completed' || status === 'error' || status === 'cancelled') {
        if (hasPendingForPath(targetPath)) {
            writeBackups.delete(callId);
            return { phase: 'already-pending', id: callId };
        }

        const backup = writeBackups.get(callId) || await backupBeforeWrite(callId, targetPath);

        if (status === 'cancelled' || status === 'error') {
            await revertTarget(targetPath, backup);
            writeBackups.delete(callId);
            return { phase: 'cancelled', id: callId };
        }

        if (isDelete) {
            // Cursor already deleted — restore until user approves
            const entry = await stagePendingWrite({
                id: callId,
                chatId,
                targetPath,
                relPath: displayRel,
                content: '',
                backup: {
                    targetPath,
                    originalContent: backup.originalContent != null ? backup.originalContent : '',
                    existed: true,
                },
                deleteRequested: true,
            });
            return { phase: 'staged', pending: publicPending(entry) };
        }

        // Capture content BEFORE revert: prefer non-empty on-disk (Cursor just wrote),
        // then non-empty tool args. Never let an empty disk read wipe good args content
        // (race: workspace-file-gate may have already reverted).
        let proposed = (content != null && String(content).length > 0) ? String(content) : '';
        try {
            const onDisk = await fs.readFile(targetPath, 'utf8');
            if (onDisk != null && onDisk !== '') {
                proposed = onDisk;
            } else if (!proposed && onDisk != null) {
                proposed = onDisk; // intentional empty write
            }
        } catch (_) {
            // disk missing (already reverted or never flushed) — keep args content
        }

        if (!proposed && backup && backup.existed === false) {
            // Last resort: re-check disk once more after a short tick (Cursor flush race)
            try {
                await new Promise((r) => setTimeout(r, 30));
                const retry = await fs.readFile(targetPath, 'utf8');
                if (retry) proposed = retry;
            } catch (_) { /* ignore */ }
        }

        const entry = await stagePendingWrite({
            id: callId,
            chatId,
            targetPath,
            relPath: displayRel,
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
    findPendingByPath,
    listPendingCreatesInDir,
    listPendingUnderDir,
    backupBeforeWrite,
    handleCursorWriteEvent,
    isWriteToolName,
    extractWriteArgs,
    publicPending,
    hasPendingForPath,
    getEventToolName,
};
