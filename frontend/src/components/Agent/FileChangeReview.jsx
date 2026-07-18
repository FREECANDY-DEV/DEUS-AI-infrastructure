import React, { useMemo } from 'react';
import { FileCode2 } from 'lucide-react';
import { computeLineDiff, partsToRows } from './fileDiff';

/**
 * Cursor-style "Review Changes" card: filename, +N −M, red/green unified diff.
 */
const FileChangeReview = ({
    filePath = 'file',
    originalContent = '',
    modifiedContent = '',
    diffParts = null,
    maxHeight = 280,
    hideHeader = false,
    bare = false,
    maxRows = 500,
}) => {
    const fileName = String(filePath).split(/[/\\]/).pop() || 'file';
    const ext = (fileName.split('.').pop() || '').toLowerCase();

    const { rows, added, removed, isNew } = useMemo(() => {
        const fromParts = partsToRows(diffParts);
        if (fromParts && fromParts.rows.length) return fromParts;
        return computeLineDiff(originalContent, modifiedContent);
    }, [originalContent, modifiedContent, diffParts]);

    return (
        <div
            style={{
                border: bare ? 'none' : '1px solid rgba(255,255,255,0.1)',
                borderRadius: bare ? 0 : 10,
                overflow: 'hidden',
                background: 'rgba(12, 12, 14, 0.92)',
                boxShadow: bare ? 'none' : '0 8px 28px rgba(0,0,0,0.35)',
            }}
            dir="ltr"
        >
            {!hideHeader && (
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 12px',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                    background: 'rgba(255,255,255,0.03)',
                }}
            >
                <FileCode2 size={14} style={{ color: '#61dafb', flexShrink: 0 }} />
                <span
                    style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#e4e4e7',
                        fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}
                    title={filePath}
                >
                    {fileName}
                </span>
                {ext && (
                    <span style={{ fontSize: 10, color: '#71717a', textTransform: 'uppercase' }}>{ext}</span>
                )}
                <span style={{ fontSize: 11, fontFamily: 'var(--font-mono, ui-monospace, monospace)', fontWeight: 650 }}>
                    {isNew && !removed ? (
                        <span style={{ color: '#4ade80' }}>+{added || rows.filter(r => r.type === 'add').length}</span>
                    ) : (
                        <>
                            <span style={{ color: '#4ade80' }}>+{added}</span>
                            <span style={{ color: '#71717a' }}> </span>
                            <span style={{ color: '#f87171' }}>−{removed}</span>
                        </>
                    )}
                </span>
            </div>
            )}

            <div
                style={{
                    maxHeight,
                    overflow: 'auto',
                    fontFamily: 'var(--font-mono, ui-monospace, Menlo, Consolas, monospace)',
                    fontSize: 12,
                    lineHeight: 1.55,
                }}
            >
                {rows.length === 0 ? (
                    <div style={{ padding: '12px 14px', color: '#71717a' }}>No changes</div>
                ) : (
                    rows.slice(0, maxRows).map((row, idx) => {
                        const bg =
                            row.type === 'add'
                                ? 'rgba(34, 197, 94, 0.14)'
                                : row.type === 'del'
                                    ? 'rgba(239, 68, 68, 0.14)'
                                    : 'transparent';
                        const fg =
                            row.type === 'add'
                                ? '#86efac'
                                : row.type === 'del'
                                    ? '#fca5a5'
                                    : '#a1a1aa';
                        const mark = row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' ';
                        return (
                            <div
                                key={idx}
                                style={{
                                    display: 'flex',
                                    background: bg,
                                    color: fg,
                                    padding: '0 10px',
                                    minHeight: 20,
                                }}
                            >
                                <span
                                    style={{
                                        userSelect: 'none',
                                        width: 18,
                                        flexShrink: 0,
                                        opacity: 0.75,
                                        textAlign: 'center',
                                    }}
                                >
                                    {mark}
                                </span>
                                <span
                                    style={{
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-word',
                                        flex: 1,
                                    }}
                                >
                                    {row.text.length ? row.text : ' '}
                                </span>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default FileChangeReview;
