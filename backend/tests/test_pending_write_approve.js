/**
 * Proves stage → approve writes non-empty content, and that
 * approve with { content: "" } does NOT clobber good staged bytes.
 *
 * Usage: node tests/test_pending_write_approve.js
 * (backend must be running on localhost:3001)
 */
const fs = require('fs').promises;
const path = require('path');

const API = process.env.DEUS_API || 'http://localhost:3001';

async function json(method, urlPath, body) {
    const res = await fetch(`${API}${urlPath}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'x-chat-id': 'default' },
        body: body != null ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${urlPath} → ${res.status}: ${data.error || JSON.stringify(data)}`);
    return data;
}

async function main() {
    const ws = await json('GET', '/api/workspace');
    const root = ws.workspaceRoot;
    if (!root) throw new Error('No workspaceRoot');
    console.log('workspace:', root);

    const good = "print('hello repro')\n# non-empty test\n";
    const rel = 'calc_test_repro.py';
    const abs = path.join(root, rel);

    // --- Test A: stage real content, approve without body content ---
    const stagedA = await json('POST', '/api/pending-writes/stage', {
        path: rel,
        content: good,
        chatId: 'default',
    });
    const idA = stagedA.pending?.id;
    if (!idA) throw new Error('stage A failed');
    if (!stagedA.pending.content || stagedA.pending.content.length === 0) {
        throw new Error('stage A stored empty content');
    }
    await json('POST', `/api/pending-writes/${encodeURIComponent(idA)}/approve`, {
        path: rel,
        chatId: 'default',
    });
    const diskA = await fs.readFile(abs, 'utf8');
    if (diskA !== good) {
        throw new Error(`Test A FAIL: disk length=${diskA.length}, expected ${good.length}`);
    }
    console.log('PASS A: stage→approve (no body content) wrote', diskA.length, 'bytes');

    // --- Test B: stage real content, approve with content:"" (Cursor/frontend bug path) ---
    const relB = 'calc_test_repro_clobber.py';
    const absB = path.join(root, relB);
    const goodB = "print('must survive empty approve')\nx = 42\n";
    const stagedB = await json('POST', '/api/pending-writes/stage', {
        path: relB,
        content: goodB,
        chatId: 'default',
    });
    const idB = stagedB.pending?.id;
    if (!idB || !stagedB.pending.content) throw new Error('stage B failed');
    await json('POST', `/api/pending-writes/${encodeURIComponent(idB)}/approve`, {
        path: relB,
        content: '',
        chatId: 'default',
    });
    const diskB = await fs.readFile(absB, 'utf8');
    if (diskB !== goodB) {
        throw new Error(
            `Test B FAIL: empty approve clobbered staged content (disk length=${diskB.length})`
        );
    }
    console.log('PASS B: approve with content:"" kept staged', diskB.length, 'bytes');

    // --- Test C: intentional empty file still works when staged empty ---
    const relC = 'calc_test_intentional_empty.py';
    const absC = path.join(root, relC);
    const stagedC = await json('POST', '/api/pending-writes/stage', {
        path: relC,
        content: '',
        chatId: 'default',
    });
    await json('POST', `/api/pending-writes/${encodeURIComponent(stagedC.pending.id)}/approve`, {
        path: relC,
        content: '',
        chatId: 'default',
    });
    const diskC = await fs.readFile(absC, 'utf8');
    if (diskC !== '') throw new Error(`Test C FAIL: expected empty file, got ${diskC.length} bytes`);
    console.log('PASS C: intentional empty stage→approve still works');

    console.log('\nAll pending-write approve proofs passed.');
}

main().catch((e) => {
    console.error('FAIL:', e.message || e);
    process.exit(1);
});
