const express = require('express');
const router = express.Router();
const path = require('path');
const {
    stagePendingWrite,
    updatePendingContent,
    approvePendingWrite,
    rejectPendingWrite,
    listPending,
    getPending,
    findPendingByPath,
} = require('../utils/pending-writes');
const { getWorkspaceRoot, resolveInWorkspace, getChatIdFromReq } = require('../utils');

const looksLikeToolCallId = (id) => /^tool[_-]/i.test(String(id || ''));

/** Resolve a real pending-write id: exact id, or by path (Cursor tool_* ids ≠ staged ids). */
function resolveApproveId(req, id, bodyPath) {
    const chatId = req.body?.chatId || req.query?.chatId || getChatIdFromReq(req);
    const direct = getPending(id);
    if (direct && !looksLikeToolCallId(id)) return id;
    if (direct && looksLikeToolCallId(id)) {
        // tool_* may collide with a staged callId — still prefer path if provided
        if (!bodyPath) return id;
    }
    if (bodyPath) {
        const byPath = findPendingByPath(bodyPath, chatId || null)
            || findPendingByPath(bodyPath, null);
        if (byPath?.id) return byPath.id;
    }
    if (direct) return id;
    return null;
}

router.get('/', (req, res) => {
    const chatId = req.query.chatId || getChatIdFromReq(req);
    res.json(listPending(chatId || null));
});

router.get('/:id', (req, res) => {
    const p = getPending(req.params.id);
    if (!p) return res.status(404).json({ error: 'Not found' });
    res.json(p);
});

/** Stage a proposed write (DEUS tools path) without touching the final file. */
router.post('/stage', async (req, res) => {
    try {
        const chatId = req.body.chatId || getChatIdFromReq(req);
        const relPath = req.body.path;
        const content = req.body.content ?? '';
        const id = req.body.id || `pw-${Date.now().toString(36)}`;
        if (!relPath) return res.status(400).json({ error: 'path required' });

        const resolved = resolveInWorkspace(req, relPath, { permissions: req.body.permissions || 'system' });
        if (!resolved.ok) return res.status(400).json({ error: resolved.error });

        let originalContent = null;
        let existed = false;
        try {
            const fs = require('fs').promises;
            originalContent = await fs.readFile(resolved.targetPath, 'utf8');
            existed = true;
        } catch (_) {}

        const entry = await stagePendingWrite({
            id,
            chatId,
            targetPath: resolved.targetPath,
            relPath,
            content,
            backup: { targetPath: resolved.targetPath, originalContent, existed },
        });
        res.json({ success: true, pending: entry });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/:id/content', async (req, res) => {
    const bodyPath = req.body?.path || req.body?.TargetFile || null;
    const id = resolveApproveId(req, req.params.id, bodyPath) || req.params.id;
    const result = await updatePendingContent(id, req.body.content ?? '');
    if (!result.ok) return res.status(404).json(result);
    res.json(result);
});

router.post('/:id/approve', async (req, res) => {
    try {
        const bodyPath = req.body?.path || req.body?.TargetFile || null;
        let id = resolveApproveId(req, req.params.id, bodyPath);
        const bodyContent = req.body && Object.prototype.hasOwnProperty.call(req.body, 'content')
            ? req.body.content
            : undefined;
        const bodyContentStr = bodyContent == null ? null : String(bodyContent);
        const hasNonEmptyBodyContent = !!(bodyContentStr && bodyContentStr.length > 0);

        // Cursor often sends tool_* before/without a staged pending — stage then approve.
        // Only stage-from-body when content is non-empty (or delete) so empty client payloads
        // cannot create/approve blank files when a proper pending already exists elsewhere.
        if (!id && bodyPath && (hasNonEmptyBodyContent || req.body?.deleteRequested)) {
            const chatId = req.body.chatId || getChatIdFromReq(req);
            const resolved = resolveInWorkspace(req, bodyPath, { permissions: req.body.permissions || 'system' });
            if (resolved.ok) {
                let originalContent = null;
                let existed = false;
                try {
                    const fs = require('fs').promises;
                    originalContent = await fs.readFile(resolved.targetPath, 'utf8');
                    existed = true;
                } catch (_) {}
                const staged = await stagePendingWrite({
                    id: `pw-${Date.now().toString(36)}`,
                    chatId,
                    targetPath: resolved.targetPath,
                    relPath: bodyPath,
                    content: bodyContentStr || '',
                    backup: { targetPath: resolved.targetPath, originalContent, existed },
                    deleteRequested: !!req.body.deleteRequested,
                });
                id = staged.id;
            }
        }

        // Idempotency: the pending may already have been approved/consumed (Approve-all
        // races, retries). If the target file now exists on disk, treat as success so the
        // client stops re-trying (this was the source of the 404 storm on Approve all).
        if (!id) {
            if (bodyPath) {
                const fsp = require('fs').promises;
                // Direct resolve first
                try {
                    const resolved = resolveInWorkspace(req, bodyPath, { permissions: req.body.permissions || 'system' });
                    if (resolved.ok) {
                        await fsp.access(resolved.targetPath);
                        return res.json({ ok: true, alreadyApplied: true, path: resolved.targetPath });
                    }
                } catch (_) { /* fall through */ }
                // Basename search (handles subdir files when only a filename was sent, and
                // corrupted absolute paths) — if it already exists anywhere in the workspace,
                // the write was already applied; report success so the client stops retrying.
                try {
                    const wantBase = String(bodyPath).replace(/\\/g, '/').split('/').pop().toLowerCase();
                    const root = getWorkspaceRoot(req);
                    const walk = async (dir, depth) => {
                        if (depth > 4) return null;
                        let ents = [];
                        try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return null; }
                        for (const e of ents) {
                            if (e.name === 'node_modules' || e.name === '.git' || e.name === '.deus-pending') continue;
                            const full = require('path').join(dir, e.name);
                            if (e.isDirectory()) { const hit = await walk(full, depth + 1); if (hit) return hit; }
                            else if (e.name.toLowerCase() === wantBase) return full;
                        }
                        return null;
                    };
                    const found = await walk(root, 0);
                    if (found) return res.json({ ok: true, alreadyApplied: true, path: found });
                } catch (_) { /* fall through to 404 */ }
            }
            return res.status(404).json({ error: 'Pending write not found' });
        }

        // Never clobber good staged content with empty/missing client content.
        // Cursor/frontend often sends { content: "" } when tool args omit fileText.
        if (bodyContentStr != null) {
            const existing = getPending(id);
            const stagedHasContent = !!(existing && existing.content && String(existing.content).length > 0);
            if (hasNonEmptyBodyContent || !stagedHasContent) {
                await updatePendingContent(id, bodyContentStr);
            }
        }
        const result = await approvePendingWrite(id);
        if (!result.ok) return res.status(404).json(result);
        res.json({ ...result, id });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/:id/reject', async (req, res) => {
    const bodyPath = req.body?.path || req.body?.TargetFile || null;
    const id = resolveApproveId(req, req.params.id, bodyPath);
    if (!id) {
        if (bodyPath) {
            try {
                const fs = require('fs').promises;
                const resolved = resolveInWorkspace(req, bodyPath, { permissions: req.body.permissions || 'system' });
                if (resolved.ok) {
                    await fs.unlink(resolved.targetPath);
                }
            } catch (_) {}
        }
        return res.json({ ok: true, alreadyResolved: true });
    }
    const result = await rejectPendingWrite(id);
    if (!result.ok && bodyPath) {
        try {
            const fs = require('fs').promises;
            const resolved = resolveInWorkspace(req, bodyPath, { permissions: req.body.permissions || 'system' });
            if (resolved.ok) {
                await fs.unlink(resolved.targetPath);
            }
        } catch (_) {}
    }
    res.json(result);
});

module.exports = router;
