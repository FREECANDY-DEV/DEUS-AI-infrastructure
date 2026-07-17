import React, { useState, useEffect, useCallback } from 'react';
import { Check, X, Edit3, Save } from 'lucide-react';

const API = 'http://localhost:3001';

/**
 * Approve / Reject / Edit+Save card for a pending file write.
 */
const PendingFileWriteCard = ({
    pendingId,
    filePath,
    initialContent = '',
    chatId,
    onApproved,
    onRejected,
    compact = false,
}) => {
    const [editing, setEditing] = useState(false);
    const [content, setContent] = useState(initialContent);
    const [savedContent, setSavedContent] = useState(initialContent);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [dirty, setDirty] = useState(false);

    useEffect(() => {
        setContent(initialContent);
        setSavedContent(initialContent);
        setDirty(false);
        setEditing(false);
    }, [pendingId, initialContent]);

    const saveEdit = async () => {
        if (!pendingId) {
            setSavedContent(content);
            setDirty(false);
            setEditing(false);
            return content;
        }
        setBusy(true);
        setError('');
        try {
            const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(pendingId)}/content`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                body: JSON.stringify({ content }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Save failed');
            setSavedContent(content);
            setDirty(false);
            setEditing(false);
            return content;
        } catch (e) {
            setError(e.message || 'Save failed');
            return null;
        } finally {
            setBusy(false);
        }
    };

    const approve = async () => {
        setBusy(true);
        setError('');
        try {
            let finalContent = savedContent;
            if (editing || dirty) {
                const saved = await saveEdit();
                if (saved == null) { setBusy(false); return; }
                finalContent = saved;
            }
            if (pendingId) {
                const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(pendingId)}/approve`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                    body: JSON.stringify({ content: finalContent }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Approve failed');
            }
            onApproved?.(finalContent);
        } catch (e) {
            setError(e.message || 'Approve failed');
        } finally {
            setBusy(false);
        }
    };

    const reject = async () => {
        setBusy(true);
        setError('');
        try {
            if (pendingId) {
                const res = await fetch(`${API}/api/pending-writes/${encodeURIComponent(pendingId)}/reject`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Reject failed');
            }
            onRejected?.();
        } catch (e) {
            setError(e.message || 'Reject failed');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div style={{
            padding: compact ? '8px 10px' : '10px 12px',
            background: 'rgba(250, 204, 21, 0.08)',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
        }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }} dir="auto">
                קובץ ממתין לאישור (זמני): <span style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{filePath}</span>
                <div style={{ marginTop: 2 }}>אישור = שמירה לדיסק · סירוב = ביטול · עריכה = שינוי לפני אישור</div>
            </div>

            {editing && (
                <textarea
                    value={content}
                    onChange={(e) => { setContent(e.target.value); setDirty(true); }}
                    disabled={busy}
                    spellCheck={false}
                    style={{
                        width: '100%',
                        minHeight: 160,
                        maxHeight: 320,
                        resize: 'vertical',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-color)',
                        borderRadius: 6,
                        padding: 8,
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                        lineHeight: 1.45,
                    }}
                />
            )}

            {error && (
                <div style={{ fontSize: 11, color: 'var(--danger)' }}>{error}</div>
            )}

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                    type="button"
                    disabled={busy}
                    onClick={reject}
                    style={{
                        flex: 1, minWidth: 90, padding: '6px 8px', background: 'transparent',
                        border: '1px solid rgba(239, 68, 68, 0.35)', color: 'var(--danger)',
                        borderRadius: 6, fontSize: 11, display: 'inline-flex', alignItems: 'center',
                        justifyContent: 'center', gap: 4, cursor: 'pointer',
                    }}
                >
                    <X size={12} /> סירוב
                </button>

                {!editing ? (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEditing(true)}
                        style={{
                            flex: 1, minWidth: 90, padding: '6px 8px', background: 'rgba(96,165,250,0.12)',
                            border: '1px solid rgba(96,165,250,0.35)', color: '#93c5fd',
                            borderRadius: 6, fontSize: 11, display: 'inline-flex', alignItems: 'center',
                            justifyContent: 'center', gap: 4, cursor: 'pointer',
                        }}
                    >
                        <Edit3 size={12} /> עריכה
                    </button>
                ) : (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={saveEdit}
                        style={{
                            flex: 1, minWidth: 90, padding: '6px 8px', background: 'rgba(250,204,21,0.12)',
                            border: '1px solid rgba(250,204,21,0.4)', color: '#fbbf24',
                            borderRadius: 6, fontSize: 11, display: 'inline-flex', alignItems: 'center',
                            justifyContent: 'center', gap: 4, cursor: 'pointer',
                        }}
                    >
                        <Save size={12} /> שמור
                    </button>
                )}

                <button
                    type="button"
                    disabled={busy}
                    onClick={approve}
                    style={{
                        flex: 1, minWidth: 90, padding: '6px 8px', background: 'rgba(39, 201, 63, 0.15)',
                        border: '1px solid rgba(39, 201, 63, 0.35)', color: 'var(--success)',
                        borderRadius: 6, fontSize: 11, display: 'inline-flex', alignItems: 'center',
                        justifyContent: 'center', gap: 4, cursor: 'pointer',
                    }}
                >
                    <Check size={12} /> אישור
                </button>
            </div>
        </div>
    );
};

export default PendingFileWriteCard;
