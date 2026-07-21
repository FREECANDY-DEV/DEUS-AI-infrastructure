const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

const { getWorkspaceRoot, isInsideWorkspace } = require('../utils');

const MAX_FILE_OPEN_SIZE = 50 * 1024 * 1024; // 50 MB
const MAX_FILE_PREVIEW_SIZE = 50 * 1024 * 1024; // 50 MB

const safePath = (req, res, next) => {
    let reqPath = (req.query && req.query.path) || (req.body && req.body.path);
    if (!reqPath) {
        reqPath = '.';
    }
    if (typeof reqPath !== 'string') {
        return res.status(400).json({ error: 'Invalid path format.' });
    }
    if(reqPath.startsWith('/')) reqPath = reqPath.substring(1);
    
    const root = getWorkspaceRoot(req);
    const targetPath = path.resolve(root, reqPath);
    if (!isInsideWorkspace(targetPath, root)) {
        return res.status(403).json({ error: 'Access denied: Path outside workspace.' });
    }
    req.targetPath = targetPath;
    req.reqPath = reqPath;
    next();
};

router.get('/list', safePath, async (req, res) => {
    try {
        const chatId = req.headers['x-chat-id'] || null;
        let items = [];
        try {
            items = await fs.readdir(req.targetPath, { withFileTypes: true });
        } catch (e) {
            if (e.code !== 'ENOENT') throw e;
            items = [];
        }

        // Hide staging folder from the explorer
        const result = items
            .filter(item => item.name !== '.deus-pending')
            .map(item => ({
                name: item.name,
                isDirectory: item.isDirectory(),
                path: path.join(req.reqPath, item.name).replace(/\\/g, '/'),
                pending: false,
                pendingKind: null,
                existed: true,
            }));

        try {
            const { listPendingCreatesInDir, listPendingUnderDir, findPendingByPath } = require('../utils/pending-writes');

            // Mark existing files/folders: pending delete (red), edit (red) or create (green)
            for (const item of result) {
                const abs = path.resolve(req.targetPath, item.name);
                const hit = findPendingByPath(abs, chatId);
                if (!hit) continue;
                if (hit.deleteRequested) {
                    // File/folder awaiting a delete approval — still on disk until approved
                    item.pending = true;
                    item.pendingId = hit.id;
                    item.existed = true;
                    item.pendingKind = 'delete';
                } else if (!item.isDirectory) {
                    item.pending = true;
                    item.pendingId = hit.id;
                    item.existed = !!hit.existed;
                    item.pendingKind = hit.existed ? 'edit' : 'create';
                }
            }

            const under = listPendingUnderDir(req.targetPath, chatId);
            const existingNames = new Set(result.map(r => r.name.toLowerCase()));

            // Virtual intermediate folders for nested pending creates (e.g. newdir/file.py)
            for (const p of under) {
                const rel = p._relFromDir || '';
                const parts = rel.split('/').filter(Boolean);
                if (parts.length < 2) continue;
                const childName = parts[0];
                const key = childName.toLowerCase();
                if (existingNames.has(key)) continue;
                const childRel = path.join(req.reqPath, childName).replace(/\\/g, '/');
                const isCreateFolder = !p.existed;
                result.push({
                    name: childName,
                    isDirectory: true,
                    path: childRel,
                    pending: true,
                    pendingId: p.id,
                    existed: !isCreateFolder,
                    pendingKind: isCreateFolder ? 'create' : 'edit',
                    virtual: true,
                });
                existingNames.add(key);
            }

            // Tint real folders that contain pending changes
            for (const item of result) {
                if (!item.isDirectory) continue;
                const childAbs = path.resolve(req.targetPath, item.name);
                const nested = under.filter((p) => {
                    const rel = p._relFromDir || '';
                    return rel === item.name || rel.startsWith(`${item.name}/`);
                });
                if (!nested.length) continue;
                const hasCreate = nested.some((p) => !p.existed);
                const hasEdit = nested.some((p) => p.existed);
                item.pending = true;
                item.pendingKind = hasCreate ? 'create' : (hasEdit ? 'edit' : item.pendingKind);
                item.existed = !hasCreate;
            }

            // Virtual nodes for brand-new files (green) — direct children of this dir
            const pendingCreates = listPendingCreatesInDir(req.targetPath, chatId);
            for (const p of pendingCreates) {
                const name = path.basename(p.targetPath || p.path || '');
                if (!name || existingNames.has(name.toLowerCase())) continue;
                const rel = String(p.path || p.relPath || name).replace(/\\/g, '/');
                result.push({
                    name,
                    isDirectory: false,
                    path: rel,
                    pending: true,
                    pendingId: p.id,
                    existed: false,
                    pendingKind: 'create',
                });
                existingNames.add(name.toLowerCase());
            }
        } catch (_) { /* pending utils optional */ }

        // Folders first (so .venv stays above files), then pending creates, then other files
        result.sort((a, b) => {
            if (a.isDirectory && !b.isDirectory) return -1;
            if (!a.isDirectory && b.isDirectory) return 1;
            if (!a.isDirectory && !b.isDirectory) {
                const aCreate = a.pendingKind === 'create' || (a.pending && a.existed === false);
                const bCreate = b.pendingKind === 'create' || (b.pending && b.existed === false);
                if (aCreate !== bCreate) return aCreate ? 1 : -1; // new files after normal files / still under folders
            }
            return a.name.localeCompare(b.name);
        });
        res.json(result);
    } catch (error) {
        if (error.code === 'ENOENT') {
            res.json([]);
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

router.post('/move', async (req, res) => {
    try {
        const { sourcePath, destPath } = req.body;
        const root = getWorkspaceRoot(req);
        
        if (typeof sourcePath !== 'string' || typeof destPath !== 'string') {
            return res.status(400).json({ error: 'Invalid path format.' });
        }
        
        const src = path.resolve(root, sourcePath || '.');
        const dest = path.resolve(root, destPath || '.');

        if (!isInsideWorkspace(src, root) || !isInsideWorkspace(dest, root)) {
            return res.status(403).json({ error: 'Access denied: Path outside workspace.' });
        }

        await fs.rename(src, dest);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/read', safePath, async (req, res) => {
    const chatId = req.headers['x-chat-id'] || null;
    const tryPending = () => {
        try {
            const { findPendingByPath } = require('../utils/pending-writes');
            return findPendingByPath(req.targetPath, chatId);
        } catch (_) {
            return null;
        }
    };

    try {
        const stat = await fs.stat(req.targetPath);
        if (!stat.isFile()) {
            return res.status(400).json({ error: 'Path is not a file.' });
        }

        // Pending create that somehow still has a ghost file, or pending edit — serve staged proposal
        const pendingHit = tryPending();
        if (pendingHit && !pendingHit.deleteRequested && !pendingHit.existed) {
            return res.json({
                success: true,
                pending: true,
                pendingId: pendingHit.id,
                existed: false,
                truncated: false,
                size: String(pendingHit.content || '').length,
                content: pendingHit.content ?? '',
                // Empty baseline → DiffEditor shows the whole file green
                originalContent: '',
            });
        }
        if (pendingHit && !pendingHit.deleteRequested && pendingHit.existed) {
            // Edit awaiting approval: show proposed content vs original
            return res.json({
                success: true,
                pending: true,
                pendingId: pendingHit.id,
                existed: true,
                truncated: false,
                size: String(pendingHit.content || '').length,
                content: pendingHit.content ?? '',
                originalContent: pendingHit.originalContent ?? '',
            });
        }

        if (stat.size > MAX_FILE_OPEN_SIZE) {
            const previewSize = Math.min(stat.size, MAX_FILE_PREVIEW_SIZE);
            const fd = await fs.open(req.targetPath, 'r');
            const buffer = Buffer.alloc(previewSize);
            await fd.read(buffer, 0, previewSize, 0);
            await fd.close();
            let preview = buffer.toString('utf8');
            if (previewSize < stat.size) {
                preview += `\n\n[Preview truncated: showing first ${previewSize} bytes of ${stat.size} bytes. Full file loading is disabled to avoid running out of memory.]`;
            }
            return res.json({ success: true, truncated: true, size: stat.size, content: preview, message: 'File is too large to open fully. Showing a preview instead.' });
        }

        const content = await fs.readFile(req.targetPath, 'utf8');
        res.json({ success: true, truncated: false, size: stat.size, content });
    } catch (error) {
        if (error.code === 'ENOENT') {
            // Brand-new file awaiting approval — serve staged content (not on disk yet)
            const pendingHit = tryPending();
            if (pendingHit && !pendingHit.deleteRequested) {
                const isNew = !pendingHit.existed;
                return res.json({
                    success: true,
                    pending: true,
                    pendingId: pendingHit.id,
                    existed: !!pendingHit.existed,
                    truncated: false,
                    size: String(pendingHit.content || '').length,
                    content: pendingHit.content ?? '',
                    originalContent: isNew ? '' : (pendingHit.originalContent ?? ''),
                });
            }
            return res.json({ success: false, existed: false, error: 'File not found', content: '' });
        }
        res.status(500).json({ error: error.message });
    }
});

router.post('/write', safePath, async (req, res) => {
    try {
        const { content } = req.body;
        await fs.mkdir(path.dirname(req.targetPath), { recursive: true });
        await fs.writeFile(req.targetPath, content, 'utf8');
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/create-folder', safePath, async (req, res) => {
    try {
        await fs.mkdir(req.targetPath, { recursive: true });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/delete', safePath, async (req, res) => {
    try {
        const stat = await fs.stat(req.targetPath);
        if (stat.isDirectory()) {
            await fs.rm(req.targetPath, { recursive: true, force: true });
        } else {
            await fs.unlink(req.targetPath);
        }
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/rename', async (req, res) => {
    try {
        const { oldPath, newPath } = req.body;
        if (typeof oldPath !== 'string' || typeof newPath !== 'string') {
            return res.status(400).json({ error: 'Invalid path format.' });
        }

        let oldP = oldPath.startsWith('/') ? oldPath.substring(1) : oldPath;
        let newP = newPath.startsWith('/') ? newPath.substring(1) : newPath;
        const root = getWorkspaceRoot(req);
        const targetOld = path.resolve(root, oldP);
        const targetNew = path.resolve(root, newP);
        
        if (!isInsideWorkspace(targetOld, root) || !isInsideWorkspace(targetNew, root)) {
             return res.status(403).json({ error: 'Access denied: Path outside workspace.' });
        }
        
        await fs.rename(targetOld, targetNew);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
