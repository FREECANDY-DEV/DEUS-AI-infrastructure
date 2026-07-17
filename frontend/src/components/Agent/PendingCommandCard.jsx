import React, { useState } from 'react';
import { Terminal, ChevronDown, Maximize2 } from 'lucide-react';
import ApprovalActionBar from './ApprovalActionBar';

/**
 * Command approval — action title in header, command once in terminal body.
 */
const PendingCommandCard = ({
    command = '',
    title = 'Approve command',
    queueLabel = '',
    liveOutput = '',
    durationLabel = '',
    onApproved,
    onRejected,
    onRunManually,
    onExpandTerminal,
}) => {
    const [busy, setBusy] = useState(false);
    const [showShellMenu, setShowShellMenu] = useState(false);

    const displayCmd = (command && String(command).trim()) ? String(command) : '';
    const output = liveOutput && String(liveOutput).trim() ? String(liveOutput) : '';

    const approve = async () => {
        setBusy(true);
        try {
            await onApproved?.();
        } catch (err) {
            console.error('Approve command failed:', err);
        } finally {
            setBusy(false);
        }
    };

    const reject = async () => {
        setBusy(true);
        try {
            await onRejected?.();
        } catch (err) {
            console.error('Reject command failed:', err);
        } finally {
            setBusy(false);
        }
    };

    const mono = 'var(--font-mono, "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace)';

    return (
        <div
            style={{
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 10,
                overflow: 'hidden',
                background: 'linear-gradient(180deg, #16161a 0%, #0e0e11 100%)',
                boxShadow: '0 10px 28px rgba(0,0,0,0.4)',
            }}
            dir="ltr"
        >
            {/* Action title only — not the raw command */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '11px 14px',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                    background: 'rgba(251, 191, 36, 0.06)',
                }}
            >
                <Terminal size={13} strokeWidth={2.5} style={{ color: '#fbbf24', flexShrink: 0 }} />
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
                    {title}
                </span>
                {durationLabel && (
                    <span
                        style={{
                            fontSize: 10,
                            fontWeight: 700,
                            color: '#a1a1aa',
                            fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                            flexShrink: 0,
                        }}
                        title="Command duration"
                    >
                        {durationLabel}
                    </span>
                )}
                {queueLabel && (
                    <span
                        style={{
                            fontSize: 10,
                            fontWeight: 700,
                            color: '#a1a1aa',
                            background: 'rgba(255,255,255,0.06)',
                            padding: '2px 7px',
                            borderRadius: 999,
                            flexShrink: 0,
                        }}
                    >
                        {queueLabel}
                    </span>
                )}
            </div>

            {/* Terminal chrome — command appears here once */}
            <div
                style={{
                    margin: '12px 12px 0',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 8,
                    overflow: 'hidden',
                    background: '#0a0a0c',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        background: 'rgba(255,255,255,0.035)',
                        borderBottom: '1px solid rgba(255,255,255,0.08)',
                        gap: 8,
                    }}
                >
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                        <div style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef4444' }} />
                        <div style={{ width: 9, height: 9, borderRadius: '50%', background: '#eab308' }} />
                        <div style={{ width: 9, height: 9, borderRadius: '50%', background: '#22c55e' }} />
                    </div>

                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <button
                            type="button"
                            disabled={busy || !displayCmd}
                            onClick={() => onRunManually?.(displayCmd)}
                            style={{
                                background: 'transparent',
                                border: '1px solid rgba(255,255,255,0.15)',
                                borderRight: 'none',
                                color: '#d4d4d8',
                                padding: '3px 8px',
                                borderRadius: '4px 0 0 4px',
                                cursor: busy || !displayCmd ? 'default' : 'pointer',
                                fontSize: 10,
                                fontWeight: 650,
                            }}
                        >
                            Run Manually
                        </button>
                        <button
                            type="button"
                            disabled={busy || !displayCmd}
                            onClick={() => setShowShellMenu(v => !v)}
                            style={{
                                background: 'transparent',
                                border: '1px solid rgba(255,255,255,0.15)',
                                color: '#d4d4d8',
                                padding: '3px 5px',
                                borderRadius: '0 4px 4px 0',
                                cursor: 'pointer',
                                display: 'inline-flex',
                            }}
                        >
                            <ChevronDown size={10} />
                        </button>
                        {showShellMenu && (
                            <div
                                style={{
                                    position: 'absolute',
                                    top: '100%',
                                    right: 0,
                                    marginTop: 4,
                                    background: '#18181b',
                                    border: '1px solid rgba(255,255,255,0.12)',
                                    borderRadius: 6,
                                    zIndex: 20,
                                    minWidth: 110,
                                    boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
                                }}
                            >
                                {['powershell', 'cmd', 'wsl', 'bash'].map((s) => (
                                    <button
                                        key={s}
                                        type="button"
                                        onClick={() => {
                                            setShowShellMenu(false);
                                            onRunManually?.(displayCmd, s);
                                        }}
                                        style={{
                                            display: 'block',
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '6px 10px',
                                            fontSize: 10,
                                            fontWeight: 600,
                                            color: '#d4d4d8',
                                            background: 'transparent',
                                            border: 'none',
                                            borderBottom: '1px solid rgba(255,255,255,0.06)',
                                            cursor: 'pointer',
                                            textTransform: 'capitalize',
                                        }}
                                    >
                                        {s}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => onExpandTerminal?.()}
                        title="Open terminal panel"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            background: 'transparent',
                            border: 'none',
                            color: '#a1a1aa',
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: 0.5,
                            textTransform: 'uppercase',
                            cursor: 'pointer',
                            fontFamily: mono,
                        }}
                    >
                        Terminal
                        <Maximize2 size={11} />
                    </button>
                </div>

                <div
                    style={{
                        padding: '14px 16px',
                        minHeight: 96,
                        fontFamily: mono,
                        fontSize: 13,
                        lineHeight: 1.6,
                        color: '#f4f4f5',
                    }}
                >
                    {displayCmd ? (
                        <div
                            style={{
                                color: '#fafafa',
                                fontWeight: 700,
                                wordBreak: 'break-word',
                                whiteSpace: 'pre-wrap',
                            }}
                            title={displayCmd}
                        >
                            <span style={{ color: '#4ade80', fontWeight: 800 }}>$ </span>
                            {displayCmd}
                        </div>
                    ) : (
                        <div style={{ color: '#71717a', fontWeight: 600 }}>No command</div>
                    )}

                    {output ? (
                        <pre
                            style={{
                                margin: '12px 0 0',
                                padding: 0,
                                border: 'none',
                                background: 'transparent',
                                color: '#d4d4d8',
                                fontWeight: 500,
                                fontSize: 12.5,
                                lineHeight: 1.55,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                                fontFamily: mono,
                            }}
                        >
                            {output}
                        </pre>
                    ) : (
                        <div
                            style={{
                                marginTop: 12,
                                color: '#a1a1aa',
                                fontSize: 12,
                                fontWeight: 600,
                            }}
                        >
                            <span style={{ color: '#fbbf24' }}>●</span> Awaiting approval
                        </div>
                    )}
                </div>
            </div>

            <ApprovalActionBar
                busy={busy}
                onReject={reject}
                onApprove={approve}
            />
        </div>
    );
};

export default PendingCommandCard;
