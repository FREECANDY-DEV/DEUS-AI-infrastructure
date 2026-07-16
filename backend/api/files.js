const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

const { getWorkspaceRoot } = require('../utils');

const MAX_FILE_OPEN_SIZE = 2 * 1024 * 1024; // 2 MB
const MAX_FILE_PREVIEW_SIZE = 256 * 1024; // 256 KB

const isInsideWorkspace = (target, root) => {
    if (target === root) return true;
    const rel = path.relative(root, target);
    return !rel.startsWith('..') && !path.isAbsolute(rel);
};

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
        const items = await fs.readdir(req.targetPath, { withFileTypes: true });
        const result = items.map(item => ({
            name: item.name,
            isDirectory: item.isDirectory(),
            path: path.join(req.reqPath, item.name).replace(/\\/g, '/')
        }));
        result.sort((a, b) => {
            if (a.isDirectory && !b.isDirectory) return -1;
            if (!a.isDirectory && b.isDirectory) return 1;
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
    try {
        const stat = await fs.stat(req.targetPath);
        if (!stat.isFile()) {
            return res.status(400).json({ error: 'Path is not a file.' });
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
            return res.status(404).json({ error: error.message });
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
