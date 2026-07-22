import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FileCode2, Maximize2, X } from 'lucide-react';
import FileChangeReview from './FileChangeReview';
import ApprovalActionBar from './ApprovalActionBar';

const API = 'http://localhost:3001';

const normPath = (p) => String(p || '').replace(/\\/g, '/').toLowerCase();

const pathsMatch = (a, b) => {
    const na = normPath(a);
    const nb = normPath(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    return na.endsWith('/' + nb) || nb.endsWith('/' + na)
        || na.split('/').pop() === nb.split('/').pop();
};

async function readContentFromCenterEditor(filePath) {
    if (!filePath) return null;
    return new Promise((resolve) => {
        let done = false;
        // MUST use let — editor may reply synchronously before setTimeout assigns
        let timer = null;
        const finish = (value) => {
            if (done) return;
            done = true;
            window.removeEventListener('editor-content-response', onRes);
            if (timer != null) clearTimeout(timer);
            resolve(value);
        };
        const onRes = (e) => {
            if (e.detail?.path && pathsMatch(e.detail.path, filePath)) {
                finish(e.detail.content ?? null);
            }
        };
        window.addEventListener('editor-content-response', onRes);
        window.dispatchEvent(new CustomEvent('request-editor-content', { detail: { path: filePath } }));
        timer = setTimeout(() => finish(null), 400);
    });
}

/** Provider tool-call ids (Cursor/OpenAI/Z.AI/Anthropic) are NOT staged pending-write ids —
 *  resolve those by file path instead of hitting a doomed GET that 404-spams the console. */
const looksLikeProviderToolId = (id) => /^(tool[_-]|call[_-]|fc_|toolu_|chatcmpl)/i.test(String(id || ''));

/** Resolve real pending-write id (Cursor tool ids often differ from staged ids). */
async function resolvePendingId(pendingId, filePath, chatId) {
    const headers = { 'x-chat-id': chatId || '' };
    const looksLikeToolId = pendingId && looksLikeProviderToolId(pendingId);

    // Prefer path lookup — Cursor call ids are not pending-write ids (avoids 404 spam/crash)
    if (filePath) {
        try {
            const q = chatId ? `?chatId=${encodeURIComponent(chatId)}` : '';
            const res = await fetch(`${API}/api/pending-writes${q}`, { headers });
            const list = await res.json().catch(() => []);
            if (Array.isArray(list)) {
                const match = list.find((p) => pathsMatch(p.path, filePath) || pathsMatch(p.targetPath, filePath));
                if (match?.id) return match.id;
            }
        } catch (_) { /* fall through */ }
    }

    if (pendingId && !looksLikeToolId) {
        try {
            const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(pendingId)}`, { headers });
            if (res.ok) return pendingId;
        } catch (_) { /* ignore */ }
    }
    return null;
}

/**
 * Approval card matching the DEUS design:
 * orange "Will edit file: …" header · red/green diff · Reject / Approve
 */
const PendingFileWriteCard = ({
    pendingId,
    filePath,
    initialContent = '',
    originalContent: originalProp = '',
    diffParts = null,
    chatId,
    onApproved,
    onRejected,
    onApproveAll,
    showApproveAll = false,
    queueLabel = '',
    durationLabel = '',
    deleteRequested = false,
    openInEditor = true,
}) => {
    const [content, setContent] = useState(initialContent);
    const [original, setOriginal] = useState(originalProp || '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [resolvedId, setResolvedId] = useState(pendingId || null);
    const [expanded, setExpanded] = useState(false);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    // Esc closes the fullscreen view
    useEffect(() => {
        if (!expanded) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setExpanded(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [expanded]);

    const fileName = String(filePath || 'file').split(/[/\\]/).pop() || 'file';
    const headerVerb = deleteRequested ? 'Will delete file' : (original ? 'Will edit file' : 'Will create file');
    const activeId = resolvedId || pendingId;

    const openCenterEditor = useCallback((path, proposed, orig) => {
        if (!path || deleteRequested) return;
        const name = String(path).split(/[/\\]/).pop();
        window.dispatchEvent(new CustomEvent('open-file', { detail: { path, name, isFile: true } }));
        window.dispatchEvent(new CustomEvent('preview-streaming-file', {
            detail: {
                path,
                content: proposed ?? '',
                originalContent: orig != null ? orig : '',
            },
        }));
    }, [deleteRequested]);

    useEffect(() => {
        setContent(initialContent);
        setError('');
        setResolvedId(pendingId || null);
    }, [pendingId, initialContent]);

    useEffect(() => {
        setOriginal(originalProp || '');
    }, [pendingId, originalProp]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const id = await resolvePendingId(pendingId, filePath, chatId);
            if (cancelled || !mountedRef.current) return;
            if (id) setResolvedId(id);

            if (!id) return;
            try {
                const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(id)}`, {
                    headers: { 'x-chat-id': chatId || '' },
                });
                if (!res.ok) return;
                const data = await res.json();
                if (cancelled || !mountedRef.current || !data) return;
                const proposed = data.content != null ? String(data.content) : initialContent;
                const orig = data.originalContent != null ? String(data.originalContent) : (originalProp || '');
                setOriginal(orig);
                setContent(proposed);
                if (openInEditor && !deleteRequested) {
                    openCenterEditor(data.path || filePath, proposed, orig);
                }
            } catch (_) { /* ignore */ }
        })();
        return () => { cancelled = true; };
    }, [pendingId, chatId, filePath, initialContent, originalProp, openInEditor, deleteRequested, openCenterEditor]);

    // Open editor once per pending card — avoid remount/setModel storms (Monaco Canceled spam)
    const openedPathRef = useRef(null);
    useEffect(() => {
        if (!openInEditor || !filePath || deleteRequested) return;
        if (openedPathRef.current === filePath) return;
        openedPathRef.current = filePath;
        openCenterEditor(filePath, initialContent, originalProp || '');
    }, [pendingId, filePath, openInEditor, deleteRequested, initialContent, originalProp, openCenterEditor]);

    const persistContent = async (id, text) => {
        if (!id) return true;
        const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(id)}/content`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
            body: JSON.stringify({ content: text }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Save failed');
        return true;
    };

    const approve = async () => {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            let finalContent = content == null ? '' : String(content);
            if (!deleteRequested) {
                const fromEditor = await readContentFromCenterEditor(filePath);
                // Prefer editor only when it has real text — empty editor often means
                // disk was reverted while staged pending still holds the proposal.
                if (fromEditor != null && String(fromEditor).length > 0) {
                    finalContent = String(fromEditor);
                }
            }

            let id = await resolvePendingId(activeId, filePath, chatId);
            if (id && mountedRef.current) setResolvedId(id);

            // Always include path so backend can resolve tool_* → real pending (or stage-then-approve)
            const approveId = id || activeId || pendingId || `pw-${Date.now().toString(36)}`;
            if (!deleteRequested && id && finalContent.length > 0) {
                await persistContent(id, finalContent);
            }
            const approveBody = {
                path: filePath,
                chatId,
                deleteRequested: !!deleteRequested,
            };
            // Omit empty content so backend never clobbers good staged bytes
            if (finalContent.length > 0 || deleteRequested) {
                approveBody.content = finalContent;
            }
            const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(approveId)}/approve`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                body: JSON.stringify(approveBody),
            });
            const data = await res.json().catch(() => ({}));
            // 404 = backend no longer holds this pending (stale card from a pre-persistence
            // restart, or already consumed). Treat as resolved so the card clears instead of
            // showing a permanent error and re-triggering doomed 404s on every click.
            if (!res.ok && res.status !== 404) throw new Error(data.error || 'Approve failed');
            if (data.id && mountedRef.current) setResolvedId(data.id);

            // Let Monaco settle before parent callback mutates editor state
            await new Promise((r) => requestAnimationFrame(() => r()));
            if (typeof onApproved === 'function') {
                await Promise.resolve(onApproved(finalContent));
            }
        } catch (e) {
            if (mountedRef.current) setError(e.message || 'Approve failed');
        } finally {
            if (mountedRef.current) setBusy(false);
        }
    };

    const reject = async () => {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            let id = await resolvePendingId(activeId, filePath, chatId);
            if (id && mountedRef.current) setResolvedId(id);

            if (id || filePath) {
                const rejectId = id || activeId || pendingId || 'unknown';
                const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(rejectId)}/reject`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                    body: JSON.stringify({ path: filePath, chatId }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok && id) throw new Error(data.error || 'Reject failed');
            }

            await new Promise((r) => requestAnimationFrame(() => r()));
            if (typeof onRejected === 'function') {
                await Promise.resolve(onRejected());
            }
        } catch (e) {
            if (mountedRef.current) setError(e.message || 'Reject failed');
        } finally {
            if (mountedRef.current) setBusy(false);
        }
    };

    return (
        <>
        <div
            style={{
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 10,
                overflow: 'hidden',
                background: 'rgba(18, 18, 22, 0.98)',
                boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            }}
            dir="ltr"
        >
            <div
                role="button"
                tabIndex={0}
                onClick={() => {
                    if (!deleteRequested) openCenterEditor(filePath, content, original);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && !deleteRequested) openCenterEditor(filePath, content, original);
                }}
                title={deleteRequested ? undefined : 'Open in center editor'}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 12px',
                    cursor: deleteRequested ? 'default' : 'pointer',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                    background: 'rgba(255,255,255,0.02)',
                }}
            >
                <FileCode2 size={15} style={{ color: '#fbbf24', flexShrink: 0 }} />
                <span
                    style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 11.5,
                        fontWeight: 650,
                        letterSpacing: 0.15,
                        color: '#fbbf24',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}
                >
                    {headerVerb}: {fileName}
                </span>
                {durationLabel && (
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#a1a1aa', fontFamily: 'var(--font-mono, ui-monospace, monospace)', flexShrink: 0 }}>
                        {durationLabel}
                    </span>
                )}
                {queueLabel && (
                    <span style={{ fontSize: 10, color: '#a1a1aa', flexShrink: 0 }}>{queueLabel}</span>
                )}
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setExpanded(true); }}
                    title="Expand — view full file"
                    style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: 6, padding: '3px 6px', cursor: 'pointer', color: '#fbbf24', flexShrink: 0,
                    }}
                >
                    <Maximize2 size={12} />
                </button>
            </div>

            <FileChangeReview
                filePath={filePath}
                originalContent={original}
                modifiedContent={content}
                diffParts={diffParts}
                maxHeight={140}
                hideHeader
                bare
            />

            {error && (
                <div style={{ padding: '6px 12px', fontSize: 11, color: '#f87171' }}>{error}</div>
            )}

            <ApprovalActionBar
                busy={busy}
                onReject={reject}
                onApprove={approve}
                onApproveAll={showApproveAll ? onApproveAll : undefined}
            />
        </div>

        {expanded && (
            <div
                onClick={() => setExpanded(false)}
                style={{
                    position: 'fixed', inset: 0, zIndex: 9999,
                    background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    padding: 24,
                }}
                dir="ltr"
            >
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        width: 'min(1100px, 96vw)', height: '90vh',
                        display: 'flex', flexDirection: 'column',
                        border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12,
                        overflow: 'hidden', background: 'rgba(18,18,22,0.99)',
                        boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
                    }}
                >
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px',
                        borderBottom: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)',
                    }}>
                        <FileCode2 size={15} style={{ color: '#fbbf24', flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 650, color: '#fbbf24', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {headerVerb}: {filePath || fileName}
                        </span>
                        <button
                            type="button"
                            onClick={() => setExpanded(false)}
                            title="Close (Esc)"
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 6, padding: '4px 7px', cursor: 'pointer', color: '#e4e4e7' }}
                        >
                            <X size={14} />
                        </button>
                    </div>
                    <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
                        <FileChangeReview
                            filePath={filePath}
                            originalContent={original}
                            modifiedContent={content}
                            diffParts={diffParts}
                            maxHeight={100000}
                            maxRows={100000}
                            hideHeader
                            bare
                        />
                    </div>
                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                        <ApprovalActionBar
                            busy={busy}
                            onReject={async () => { await reject(); setExpanded(false); }}
                            onApprove={async () => { await approve(); setExpanded(false); }}
                            onApproveAll={showApproveAll ? onApproveAll : undefined}
                        />
                    </div>
                </div>
            </div>
        )}
        </>
    );
};

export default PendingFileWriteCard;
