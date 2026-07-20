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

const DATA_DIR = path.join(__dirname, '../data/notebooks');
const NOTES_DIR = path.join(DATA_DIR, 'notes');

const ensureDirs = async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.mkdir(NOTES_DIR, { recursive: true });
};

router.get('/state', async (req, res) => {
    try {
        await ensureDirs();
        const indexPath = path.join(DATA_DIR, 'index.json');
        const legacyPath = path.join(DATA_DIR, 'notebook.json');
        
        let state = { bookCollections: [], books: [], groups: [], notes: [] };

        // Handle legacy notebook.json migration
        try {
            const legacyData = await fs.readFile(legacyPath, 'utf8');
            const parsed = JSON.parse(legacyData);
            if (parsed) {
                state.bookCollections = parsed.bookCollections || [];
                state.books = parsed.books || [];
                state.groups = parsed.groups || [];
                state.notes = parsed.notes || [];
                
                // Write notes individually
                for (const note of state.notes) {
                    if (note && note.id) {
                        await fs.writeFile(path.join(NOTES_DIR, `${note.id}.json`), JSON.stringify(note, null, 2), 'utf8');
                    }
                }
                
                // Save structural index
                const indexState = { ...state };
                delete indexState.notes;
                await fs.writeFile(indexPath, JSON.stringify(indexState, null, 2), 'utf8');
                
                // Remove legacy file
                await fs.rename(legacyPath, path.join(DATA_DIR, 'notebook.json.bak')).catch(() => {});
            }
        } catch (e) {
            // Legacy file doesn't exist, read index.json
            try {
                const indexData = await fs.readFile(indexPath, 'utf8');
                const parsed = JSON.parse(indexData);
                state.bookCollections = parsed.bookCollections || [];
                state.books = parsed.books || [];
                state.groups = parsed.groups || [];
            } catch (err) {
                // If index.json also doesn't exist, return empty state
            }
        }

        // Always read individual notes from directory
        try {
            const files = await fs.readdir(NOTES_DIR);
            const notes = [];
            for (const file of files) {
                if (file.endsWith('.json')) {
                    try {
                        const noteData = await fs.readFile(path.join(NOTES_DIR, file), 'utf8');
                        notes.push(JSON.parse(noteData));
                    } catch(err) {
                        console.error(`Failed to read note file: ${file}`, err);
                    }
                }
            }
            state.notes = notes;
        } catch (err) {
            state.notes = [];
        }

        res.json(state);
    } catch (e) {
        console.error('Failed to get notebook state:', e);
        res.status(500).json({ error: 'Failed to read notebook state' });
    }
});

router.post('/state', express.json({ limit: '50mb' }), async (req, res) => {
    try {
        await ensureDirs();
        const state = req.body;
        if (!state) return res.status(400).json({ error: 'Missing body' });

        const indexState = {
            bookCollections: state.bookCollections || [],
            books: state.books || [],
            groups: state.groups || []
        };
        await fs.writeFile(path.join(DATA_DIR, 'index.json'), JSON.stringify(indexState, null, 2), 'utf8');

        if (Array.isArray(state.notes)) {
            const currentFiles = new Set((await fs.readdir(NOTES_DIR)).filter(f => f.endsWith('.json')));
            
            for (const note of state.notes) {
                if (note && note.id) {
                    const filename = `${note.id}.json`;
                    await fs.writeFile(path.join(NOTES_DIR, filename), JSON.stringify(note, null, 2), 'utf8');
                    currentFiles.delete(filename);
                }
            }

            // Remove notes that no longer exist in the state
            for (const file of currentFiles) {
                await fs.unlink(path.join(NOTES_DIR, file)).catch(() => {});
            }
        }

        res.json({ success: true });
    } catch (e) {
        console.error('Failed to save notebook state:', e);
        res.status(500).json({ error: e.message });
    }
});

router.post('/auto-save', express.text({ limit: '50mb' }), async (req, res) => {
    try {
        await ensureDirs();
        const { ws, tool } = req.query;
        const output = req.body;
        
        if (!ws || !tool || !output) return res.status(400).json({ error: 'Missing ws, tool, or body' });

        const indexPath = path.join(DATA_DIR, 'index.json');
        let indexData = { bookCollections: [], books: [], groups: [] };
        try {
            indexData = JSON.parse(await fs.readFile(indexPath, 'utf8'));
        } catch (err) {
            // File might not exist
        }

        const bookId = `ws_${ws}`;
        let book = indexData.books.find(b => b.id === bookId);
        
        if (!book) {
            book = {
                id: bookId,
                title: `${ws} Workspace`,
                color: 'blue',
                groupId: null,
                updatedAt: Date.now()
            };
            indexData.books.push(book);
            await fs.writeFile(indexPath, JSON.stringify(indexData, null, 2), 'utf8');
        }

        const noteId = `n_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        const note = {
            id: noteId,
            bookId: bookId,
            title: `${tool.toUpperCase()} Scan Results`,
            content: `### Automated ${tool.toUpperCase()} Scan Output\n\n\`\`\`text\n${output}\n\`\`\`\n`,
            tags: [tool, 'auto-scan'],
            attachments: [],
            updatedAt: Date.now()
        };

        await fs.writeFile(path.join(NOTES_DIR, `${noteId}.json`), JSON.stringify(note, null, 2), 'utf8');
        res.json({ success: true, noteId });
    } catch (e) {
        console.error('Failed to auto-save scan:', e);
        res.status(500).json({ error: 'Failed to auto-save scan' });
    }
});

router.post('/notes/:id', express.json({ limit: '10mb' }), async (req, res) => {
    try {
        await ensureDirs();
        const note = req.body;
        if (!note || !note.id) return res.status(400).json({ error: 'Invalid note data' });
        
        await fs.writeFile(path.join(NOTES_DIR, `${note.id}.json`), JSON.stringify(note, null, 2), 'utf8');
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.delete('/notes/:id', async (req, res) => {
    try {
        await ensureDirs();
        const noteId = req.params.id;
        if (!noteId) return res.status(400).json({ error: 'Invalid note ID' });
        
        await fs.unlink(path.join(NOTES_DIR, `${noteId}.json`)).catch(() => {});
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
