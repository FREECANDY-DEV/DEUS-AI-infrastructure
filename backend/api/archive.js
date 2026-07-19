const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

const dataDir = path.join(__dirname, '../data');
const archiveFile = () => path.join(dataDir, 'archive-summary.json');

const init = async () => {
    try { await fs.mkdir(dataDir, { recursive: true }); } catch (e) {}
};
init();

router.get('/', async (req, res) => {
    try {
        const raw = await fs.readFile(archiveFile(), 'utf8');
        const json = JSON.parse(raw || '{}');
        res.json({ ok: true, archive: json });
    } catch (e) {
        res.json({ ok: true, archive: {} });
    }
});

router.post('/', async (req, res) => {
    try {
        const body = req.body || {};
        const payload = {
            savedAt: Date.now(),
            meta: body.meta || body,
        };
        await fs.writeFile(archiveFile(), JSON.stringify(payload, null, 2), 'utf8');
        res.json({ ok: true });
    } catch (e) {
        console.error('Archive save failed:', e.message);
        res.status(500).json({ ok: false, error: e.message });
    }
});
router.delete('/', async (req, res) => {
    try {
        await fs.unlink(archiveFile());
    } catch (e) {}
    res.json({ ok: true });
});

module.exports = router;
