const fs = require('fs').promises;
const path = require('path');
const {
    stagePendingWrite,
    listPending,
} = require('./pending-writes');

const IGNORE_DIR_NAMES = new Set([
    '.git',
    '.deus-pending',
    'node_modules',
    '.venv',
    'venv',
    '__pycache__',
    'dist',
    'build',
    '.cursor',
    '.idea',
    '.vscode',
]);

function shouldIgnoreRel(relPath) {
    const parts = String(relPath || '').split(/[/\\]/).filter(Boolean);
    if (!parts.length) return true;
    if (parts.some((p) => IGNORE_DIR_NAMES.has(p))) return true;
    const base = parts[parts.length - 1];
    if (base.endsWith('.pending')) return true;
    if (base === 'chat.json') return true;
    return false;
}

async function walkFiles(root, base = root, out = []) {
    let entries;
    try {
        entries = await fs.readdir(root, { withFileTypes: true });
    } catch (_) {
        return out;
    }
    for (const ent of entries) {
        const abs = path.join(root, ent.name);
        const rel = path.relative(base, abs);
        if (shouldIgnoreRel(rel)) continue;
        if (ent.isDirectory()) {
            await walkFiles(abs, base, out);
            continue;
        }
        if (!ent.isFile()) continue;
        try {
            const st = await fs.stat(abs);
            out.push({
                abs,
                rel: rel.split(path.sep).join('/'),
                mtimeMs: st.mtimeMs,
                size: st.size,
            });
        } catch (_) { /* skip */ }
    }
    return out;
}

const TEXT_SNAPSHOT_MAX_BYTES = 1.5 * 1024 * 1024; // 1.5MB — enough for source files

function looksTexty(relPath, size) {
    if (size > TEXT_SNAPSHOT_MAX_BYTES) return false;
    const ext = path.extname(relPath).toLowerCase();
    if (!ext) return size < 256 * 1024;
    const textExts = new Set([
        '.txt', '.md', '.json', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
        '.py', '.rb', '.go', '.rs', '.java', '.kt', '.c', '.h', '.cpp', '.hpp',
        '.cs', '.php', '.html', '.htm', '.css', '.scss', '.less', '.xml', '.yml',
        '.yaml', '.toml', '.ini', '.cfg', '.env', '.sh', '.bash', '.ps1', '.bat',
        '.cmd', '.sql', '.graphql', '.vue', '.svelte', '.svg', '.csv', '.log',
        '.gitignore', '.dockerignore', '.editorconfig', '.prettierrc', '.eslintrc',
    ]);
    if (textExts.has(ext)) return true;
    // extensionless config-ish names
    const base = path.basename(relPath).toLowerCase();
    if (['dockerfile', 'makefile', 'license', 'readme'].includes(base)) return true;
    return false;
}

/**
 * Snapshot workspace files. Text content is cached up-front so we can revert
 * after Cursor writes (post-hoc disk reads would see the new content).
 */
async function createWorkspaceSnapshot(cwd) {
    const root = path.resolve(cwd || process.cwd());
    const files = await walkFiles(root);
    /** @type {Map<string, { abs: string, mtimeMs: number, size: number, content: string|null }>} */
    const map = new Map();
    for (const f of files) {
        let content = null;
        if (looksTexty(f.rel, f.size)) {
            content = await readTextSafe(f.abs);
        }
        map.set(f.rel, {
            abs: f.abs,
            mtimeMs: f.mtimeMs,
            size: f.size,
            content,
        });
    }
    return { root, files: map, createdAt: Date.now() };
}

async function readTextSafe(abs) {
    try {
        return await fs.readFile(abs, 'utf8');
    } catch (_) {
        return null;
    }
}

function hasPendingForAbs(absPath) {
    const norm = path.resolve(absPath);
    return listPending().some((p) => path.resolve(p.targetPath) === norm && p.status === 'pending');
}

/**
 * Detect new/changed files since snapshot, stage them for approval, revert disk.
 */
async function stageWorkspaceDiffs(snapshot, { chatId, autoApproveFiles = false } = {}) {
    if (!snapshot?.root || !snapshot.files) return [];
    const current = await walkFiles(snapshot.root);
    const staged = [];
    const seen = new Set();

    for (const f of current) {
        seen.add(f.rel);
        const prev = snapshot.files.get(f.rel);
        const changed = !prev || prev.mtimeMs !== f.mtimeMs || prev.size !== f.size;
        if (!changed) continue;
        if (hasPendingForAbs(f.abs)) continue;

        let originalContent = null;
        let existed = false;
        if (prev) {
            existed = true;
            // Prefer content captured at snapshot time (before Cursor wrote).
            originalContent = prev.content;
            if (originalContent == null) {
                // Binary/large file — cannot build a text diff; still gate by reverting mtime via unlink+skip
                // or leave as opaque: treat prior as empty so user sees full new content in green.
                originalContent = '';
            }
        }

        const proposed = (await readTextSafe(f.abs));
        if (proposed == null) continue; // unreadable / binary mid-write
        // Skip no-op (identical content)
        if (existed && originalContent === proposed) {
            snapshot.files.set(f.rel, {
                abs: f.abs,
                mtimeMs: f.mtimeMs,
                size: f.size,
                content: proposed,
            });
            continue;
        }

        const id = `fs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        try {
            const entry = await stagePendingWrite({
                id,
                chatId,
                targetPath: f.abs,
                relPath: f.rel,
                content: proposed,
                backup: { targetPath: f.abs, originalContent, existed },
            });
            if (autoApproveFiles) {
                const { approvePendingWrite } = require('./pending-writes');
                await approvePendingWrite(entry.id);
                snapshot.files.set(f.rel, {
                    abs: f.abs,
                    mtimeMs: Date.now(),
                    size: Buffer.byteLength(proposed, 'utf8'),
                    content: proposed,
                });
            } else {
                // Disk reverted — snapshot should keep pre-change state
                if (prev) {
                    snapshot.files.set(f.rel, prev);
                } else {
                    snapshot.files.delete(f.rel);
                }
            }
            staged.push(entry);
        } catch (err) {
            console.warn('[workspace-file-gate] stage failed:', f.rel, err?.message || err);
        }
    }

    // Deleted files: existed in snapshot, gone now — restore until user approves delete
    for (const [rel, prev] of snapshot.files.entries()) {
        if (seen.has(rel)) continue;
        if (hasPendingForAbs(prev.abs)) continue;
        const originalContent = prev.content != null ? prev.content : '';
        const id = `fs-del-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        try {
            const entry = await stagePendingWrite({
                id,
                chatId,
                targetPath: prev.abs,
                relPath: rel,
                content: '',
                backup: { targetPath: prev.abs, originalContent, existed: true },
                deleteRequested: true,
            });
            if (autoApproveFiles) {
                const { approvePendingWrite } = require('./pending-writes');
                await approvePendingWrite(entry.id);
                snapshot.files.delete(rel);
            } else {
                staged.push(entry);
            }
        } catch (err) {
            console.warn('[workspace-file-gate] delete-stage failed:', rel, err?.message || err);
        }
    }

    return staged;
}

module.exports = {
    createWorkspaceSnapshot,
    stageWorkspaceDiffs,
    shouldIgnoreRel,
};
