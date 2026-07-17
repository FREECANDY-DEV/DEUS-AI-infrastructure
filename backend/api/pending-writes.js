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
} = require('../utils/pending-writes');
const { getWorkspaceRoot, resolveInWorkspace, getChatIdFromReq } = require('../utils');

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
    const result = await updatePendingContent(req.params.id, req.body.content ?? '');
    if (!result.ok) return res.status(404).json(result);
    res.json(result);
});

router.post('/:id/approve', async (req, res) => {
    if (req.body && req.body.content != null) {
        await updatePendingContent(req.params.id, req.body.content);
    }
    const result = await approvePendingWrite(req.params.id);
    if (!result.ok) return res.status(404).json(result);
    res.json(result);
});

router.post('/:id/reject', async (req, res) => {
    const result = await rejectPendingWrite(req.params.id);
    if (!result.ok) return res.status(404).json(result);
    res.json(result);
});

module.exports = router;
