/**
 * Lightweight line diff for Cursor-style Review Changes cards.
 * Returns unified rows: { type: 'add'|'del'|'ctx', text }
 * and counts { added, removed }.
 */
export function computeLineDiff(original, modified) {
    const a = String(original ?? '').replace(/\r\n/g, '\n').split('\n');
    const b = String(modified ?? '').replace(/\r\n/g, '\n').split('\n');

    // Drop trailing empty line artifacts from split
    if (a.length && a[a.length - 1] === '') a.pop();
    if (b.length && b[b.length - 1] === '') b.pop();

    const n = a.length;
    const m = b.length;
    // Avoid O(n*m) crash on large files
    if (n * m > 250_000) {
        const rows = [];
        let added = 0;
        let removed = 0;
        for (const text of a) { rows.push({ type: 'del', text }); removed++; }
        for (const text of b) { rows.push({ type: 'add', text }); added++; }
        return { rows, added, removed, isNew: !String(original ?? '').length && String(modified ?? '').length > 0 };
    }
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            dp[i][j] = a[i] === b[j]
                ? dp[i + 1][j + 1] + 1
                : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
    }

    const rows = [];
    let i = 0;
    let j = 0;
    let added = 0;
    let removed = 0;
    while (i < n && j < m) {
        if (a[i] === b[j]) {
            rows.push({ type: 'ctx', text: a[i] });
            i++;
            j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            rows.push({ type: 'del', text: a[i] });
            removed++;
            i++;
        } else {
            rows.push({ type: 'add', text: b[j] });
            added++;
            j++;
        }
    }
    while (i < n) {
        rows.push({ type: 'del', text: a[i++] });
        removed++;
    }
    while (j < m) {
        rows.push({ type: 'add', text: b[j++] });
        added++;
    }

    return { rows, added, removed, isNew: !String(original ?? '').length && String(modified ?? '').length > 0 };
}

/** Convert jsdiff-style parts ({ value, added, removed }) to our rows. */
export function partsToRows(parts) {
    if (!Array.isArray(parts)) return null;
    const rows = [];
    let added = 0;
    let removed = 0;
    for (const part of parts) {
        if (!part || typeof part.value !== 'string') continue;
        let lines = part.value.split('\n');
        if (lines.length && lines[lines.length - 1] === '') lines = lines.slice(0, -1);
        const type = part.added ? 'add' : part.removed ? 'del' : 'ctx';
        for (const text of lines) {
            rows.push({ type, text });
            if (type === 'add') added++;
            if (type === 'del') removed++;
        }
    }
    return { rows, added, removed, isNew: false };
}
