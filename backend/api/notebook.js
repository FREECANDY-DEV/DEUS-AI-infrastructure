const express = require('express');
const fs = require('fs').promises;
const path = require('path');

const router = express.Router();

const REPO_ROOT = path.resolve(__dirname, '../..');
const README_PATH = path.join(REPO_ROOT, 'README.md');

const SECTION_TITLES = {
    'what-is-deus': '👁️ What is DEUS?',
    'feature-drop': '✨ Feature Drop',
    'landing-ux': '🖥 Landing UX',
    'plugins': '🧩 Plugins',
    'surface-map': '🗺 Surface Map',
    'boot-sequence': '🚀 Boot Sequence',
    'plug-in-your-brain-api-keys': '🔌 API Keys',
    'api-surface': '🔌 API Surface',
    'testing': '🧪 Testing',
    'security': '🔐 Security',
    'repo-layout': '🧱 Repo Layout',
    'stack-pills': '🧱 Stack Pills'
};

const SECTION_GROUPS = {
    'what-is-deus': 'Introduction',
    'feature-drop': 'Features & UX',
    'landing-ux': 'Features & UX',
    'plugins': 'Features & UX',
    'surface-map': 'Reference',
    'boot-sequence': 'Development',
    'plug-in-your-brain-api-keys': 'Development',
    'api-surface': 'Reference',
    'testing': 'Development',
    'security': 'Development',
    'repo-layout': 'Reference',
    'stack-pills': 'Reference'
};

const rewriteReadmeAssetPaths = (markdown) => {
    if (!markdown) return '';
    return markdown
        .replace(/src="readme-assets\//g, 'src="/readme-assets/')
        .replace(/src='readme-assets\//g, "src='/readme-assets/");
};

const parseReadmeSections = (raw) => {
    const text = String(raw || '').replace(/\r\n/g, '\n');
    const anchorRe = /<a name="([^"]+)"><\/a>/g;
    const hits = [];
    let m;
    while ((m = anchorRe.exec(text)) !== null) {
        hits.push({ id: m[1], index: m.index });
    }

    const sections = [];
    if (hits.length && hits[0].index > 0) {
        const intro = text.slice(0, hits[0].index).trim();
        if (intro.length > 40) {
            sections.push({
                id: 'readme-intro',
                title: '🏠 README Home',
                group: 'Introduction',
                content: rewriteReadmeAssetPaths(intro),
                exact: true
            });
        }
    }

    hits.forEach((hit, i) => {
        const start = hit.index;
        const end = i + 1 < hits.length ? hits[i + 1].index : text.length;
        const slice = text.slice(start, end).trim();
        sections.push({
            id: hit.id,
            title: SECTION_TITLES[hit.id] || hit.id.replace(/-/g, ' '),
            group: SECTION_GROUPS[hit.id] || 'Reference',
            content: rewriteReadmeAssetPaths(slice),
            exact: true
        });
    });

    if (!sections.length) {
        sections.push({
            id: 'readme-full',
            title: 'README.md',
            group: null,
            content: rewriteReadmeAssetPaths(text),
            exact: true
        });
    }

    return sections;
};

router.get('/state', async (req, res) => {
    try {
        const statePath = path.join(__dirname, '../data/notebooks/notebook.json');
        const data = await fs.readFile(statePath, 'utf8');
        res.json(JSON.parse(data));
    } catch (e) {
        res.status(404).json({ error: 'No notebook state found' });
    }
});

router.post('/state', express.json({ limit: '50mb' }), async (req, res) => {
    try {
        const dirPath = path.join(__dirname, '../data/notebooks');
        await fs.mkdir(dirPath, { recursive: true });
        
        const statePath = path.join(dirPath, 'notebook.json');
        await fs.writeFile(statePath, JSON.stringify(req.body, null, 2), 'utf8');
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/github-readme', async (_req, res) => {
    try {
        const raw = await fs.readFile(README_PATH, 'utf8');
        const sections = parseReadmeSections(raw);
        const groups = [...new Set(sections.map(s => s.group).filter(Boolean))];
        res.json({
            ok: true,
            bookName: 'DEUS · README',
            source: 'README.md',
            sourcePath: README_PATH,
            assetBase: '/readme-assets',
            fullContent: rewriteReadmeAssetPaths(raw),
            sections,
            groups,
            pageCount: sections.length + 1
        });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message || 'Failed to read README.md' });
    }
});

module.exports = router;
