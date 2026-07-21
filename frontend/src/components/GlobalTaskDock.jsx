import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createManagedSocket } from '../utils/managedSocket';
import { ListChecks, Square, Ban, X, TerminalSquare, MessageSquare, Loader, FileCode2, Activity } from 'lucide-react';

const API = 'http://localhost:3001';

function formatElapsed(startTime) {
    if (!startTime) return '';
    const ms = Date.now() - new Date(startTime).getTime();
    if (Number.isNaN(ms) || ms < 0) return '';
    const s = Math.floor(ms / 1000);
    if (s < 60) return `${s}s`;
    return `${Math.floor(s / 60)}m ${s % 60}s`;
}

function sourceLabel(source, kind) {
    if (kind === 'agent' || source === 'agent') return 'Agent';
    if (source === 'script') return 'Script';
    return 'Task';
}

/**
 * Global running-process dock — a small floating button (bottom-right) that opens
 * a compact management panel listing every running process across all chats,
 * labelled with which chat it belongs to, each stoppable individually.
 */
const GlobalTaskDock = ({ 
    currentChatId = null, 
    inline = false,
    aiLoading = false,
    aiStatusText = '',
    aiFileNames = [],
    onStopAi = null
}) => {
    const [tasks, setTasks] = useState([]);
    const [open, setOpen] = useState(false);
    const [chatNames, setChatNames] = useState({});
    const [, setNow] = useState(Date.now());
    const openRef = useRef(open);
    openRef.current = open;

    const refresh = useCallback(() => {
        fetch(`${API}/api/tasks`)
            .then(res => res.json())
            .then(data => setTasks(Array.isArray(data) ? data.filter(t => t.status === 'running') : []))
            .catch(() => {});
    }, []);

    const refreshChatNames = useCallback(() => {
        fetch(`${API}/api/chats`)
            .then(res => res.json())
            .then(data => {
                const map = {};
                const list = Array.isArray(data?.chats) ? data.chats : (Array.isArray(data) ? data : []);
                for (const c of list) {
                    if (c && c.id) map[String(c.id)] = c.name || c.title || String(c.id);
                }
                setChatNames(map);
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        refresh();
        refreshChatNames();
        const tick = setInterval(() => setNow(Date.now()), 1000);
        const poll = setInterval(refresh, 2500);
        let ws;
        try {
            ws = createManagedSocket('ws://localhost:3001/api/task-events');
            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'task-started') {
                        setTasks(prev => {
                            const exists = prev.some(t => t.id === data.payload.id);
                            if (exists) return prev.map(t => t.id === data.payload.id ? { ...t, ...data.payload } : t);
                            return [{ ...data.payload, status: 'running' }, ...prev];
                        });
                    } else if (data.type === 'task-stopped' || data.type === 'tool-stopped') {
                        const id = data.payload?.id || (data.payload?.toolCallId ? `agent-${data.payload.toolCallId}` : null);
                        if (id) setTasks(prev => prev.filter(t => t.id !== id));
                    }
                } catch (_) {}
            };
        } catch (_) {}
        return () => {
            clearInterval(tick);
            clearInterval(poll);
            if (ws) ws.close();
        };
    }, [refresh, refreshChatNames]);

    useEffect(() => {
        // removed auto-expand on aiLoading
    }, [aiLoading]);

    const chatLabel = (cid) => {
        if (!cid) return 'Unknown chat';
        if (currentChatId && String(cid) === String(currentChatId)) return 'This chat';
        const name = chatNames[String(cid)];
        if (name) return name.length > 22 ? name.slice(0, 22) + '…' : name;
        return String(cid).length > 14 ? String(cid).slice(0, 14) + '…' : String(cid);
    };

    const killTask = async (task, e) => {
        e?.stopPropagation?.();
        try {
            await fetch(`${API}/api/tasks/${encodeURIComponent(task.id)}/kill`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-chat-id': task.chatId || '' },
                body: JSON.stringify({ pid: task.pid || null, command: task.command || '', chatId: task.chatId || null }),
            });
        } catch (_) { /* ignore */ }
        setTasks(prev => prev.filter(t => t.id !== task.id));
    };

    const killAll = async (e) => {
        e?.stopPropagation?.();
        try {
            await fetch(`${API}/api/tasks/kill-all?forceAll=1`, { method: 'POST' });
        } catch (_) { /* ignore */ }
        setTasks([]);
    };

    const count = tasks.length;
    const showAi = !!aiLoading;
    const badgeCount = (inline && currentChatId) 
        ? tasks.filter(t => String(t.chatId) === String(currentChatId)).length 
        : count;
    const displayCount = badgeCount + (showAi ? 1 : 0);

    // Group tasks by chat for a tidy, professional listing
    const groups = tasks.reduce((acc, t) => {
        const key = String(t.chatId || 'unknown');
        (acc[key] = acc[key] || []).push(t);
        return acc;
    }, {});

    const wrapperStyle = inline
        ? { display: 'inline-flex', zIndex: 100 }
        : { position: 'fixed', right: 20, bottom: 20, zIndex: 3000 };

    return (
        <div style={wrapperStyle} dir="ltr">
            {open && (
                <div
                    style={{
                        position: 'absolute',
                        bottom: inline ? 'calc(100% + 8px)' : 56,
                        left: inline ? 0 : 'auto',
                        right: inline ? 0 : 0,
                        transform: 'none',
                        width: inline ? '100%' : 340,
                        maxWidth: inline ? 'none' : 'calc(100vw - 40px)',
                        maxHeight: 'min(420px, 60vh)',
                        display: 'flex',
                        flexDirection: 'column',
                        background: 'rgba(16,16,20,0.98)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: 12,
                        boxShadow: '0 18px 50px rgba(0,0,0,0.55)',
                        overflow: 'hidden',
                        backdropFilter: 'blur(10px)',
                    }}
                >
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px',
                        borderBottom: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)',
                    }}>
                        <ListChecks size={15} color="#60a5fa" />
                        <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: '#e4e4e7', letterSpacing: '0.02em' }}>
                            Running processes
                        </span>
                        <span style={{
                            fontSize: 11, fontWeight: 700, color: count ? '#60a5fa' : '#71717a',
                            background: count ? 'rgba(96,165,250,0.14)' : 'transparent',
                            borderRadius: 20, padding: '1px 8px', minWidth: 20, textAlign: 'center',
                        }}>
                            {count}
                        </span>
                        {showAi && count === 0 && onStopAi && (
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); onStopAi(); }}
                                title="Stop AI task"
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px',
                                    borderRadius: 6, border: '1px solid rgba(248,113,113,0.35)',
                                    background: 'transparent', color: '#f87171', fontSize: 10.5, fontWeight: 650, cursor: 'pointer',
                                }}
                            >
                                <Ban size={11} /> Stop
                            </button>
                        )}
                        {count > 0 && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    if (showAi && onStopAi) onStopAi();
                                    killAll(e);
                                }}
                                title="Stop all running processes"
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px',
                                    borderRadius: 6, border: '1px solid rgba(248,113,113,0.35)',
                                    background: 'transparent', color: '#f87171', fontSize: 10.5, fontWeight: 650, cursor: 'pointer',
                                }}
                            >
                                <Ban size={11} /> Stop all
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            title="Close"
                            style={{ display: 'inline-flex', alignItems: 'center', background: 'transparent', border: 'none', color: '#a1a1aa', cursor: 'pointer', padding: 2 }}
                        >
                            <X size={15} />
                        </button>
                    </div>

                    <div style={{ overflowY: 'auto', flex: 1 }}>
                        {!showAi && count === 0 ? (
                            <div style={{ padding: '22px 14px', textAlign: 'center', color: '#71717a', fontSize: 12 }}>
                                No processes are running.
                            </div>
                        ) : (
                            <>
                                {showAi && (
                                    <div style={{
                                        padding: '12px 14px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 10,
                                        borderBottom: count > 0 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                                    }}>
                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                            fontSize: 12,
                                            color: '#67e8f9',
                                            fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                            fontWeight: 500,
                                        }}>
                                            <Loader size={13} style={{ animation: 'spin 1.5s linear infinite' }} />
                                            <span>{aiStatusText || 'AI is processing…'}</span>
                                        </div>
                                        {aiFileNames.length > 0 && (
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                                {aiFileNames.slice(0, 12).map((name, i) => (
                                                    <span
                                                        key={`${name}-${i}`}
                                                        style={{
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 4,
                                                            background: 'rgba(74, 222, 128, 0.12)',
                                                            color: '#4ade80',
                                                            padding: '3px 8px',
                                                            borderRadius: 4,
                                                            fontSize: 10.5,
                                                            fontWeight: 650,
                                                            fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                                        }}
                                                    >
                                                        <FileCode2 size={11} />
                                                        {name}
                                                    </span>
                                                ))}
                                                {aiFileNames.length > 12 && (
                                                    <span style={{ fontSize: 10.5, color: '#71717a' }}>+{aiFileNames.length - 12}</span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                                {Object.entries(groups).map(([cid, list]) => (
                                <div key={cid}>
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px',
                                        background: 'rgba(255,255,255,0.02)',
                                        borderBottom: '1px solid rgba(255,255,255,0.05)',
                                        position: 'sticky', top: 0,
                                    }}>
                                        <MessageSquare size={11} color="#c4b5fd" />
                                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#c4b5fd', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {chatLabel(cid === 'unknown' ? null : cid)}
                                        </span>
                                        <span style={{ marginLeft: 'auto', fontSize: 9.5, color: '#71717a' }}>{list.length}</span>
                                    </div>
                                    {list.map(task => (
                                        <div key={task.id} style={{
                                            display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 12px',
                                            borderBottom: '1px solid rgba(255,255,255,0.04)',
                                        }}>
                                            <TerminalSquare size={13} style={{ marginTop: 2, flexShrink: 0, color: '#93c5fd' }} />
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 2 }}>
                                                    <span style={{
                                                        fontSize: 8.5, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700,
                                                        color: task.source === 'agent' || task.kind === 'agent' ? '#c4b5fd' : '#67e8f9',
                                                    }}>
                                                        {sourceLabel(task.source, task.kind)}
                                                    </span>
                                                    {task.pid ? (
                                                        <span style={{ fontSize: 8.5, color: '#52525b', fontFamily: 'var(--font-mono, monospace)' }}>pid {task.pid}</span>
                                                    ) : null}
                                                    <span style={{ fontSize: 8.5, color: '#71717a', marginLeft: 'auto' }}>{formatElapsed(task.startTime)}</span>
                                                </div>
                                                <div style={{
                                                    fontSize: 10.5, color: '#d4d4d8', fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                                    wordBreak: 'break-all', lineHeight: 1.35,
                                                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                                                }}>
                                                    {task.command}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => killTask(task, e)}
                                                title="Stop this process"
                                                style={{
                                                    flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 7px',
                                                    background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.3)',
                                                    color: '#f87171', borderRadius: 5, fontSize: 9.5, fontWeight: 650, cursor: 'pointer',
                                                }}
                                            >
                                                <Square size={9} fill="currentColor" /> Stop
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ))}
                            </>
                        )}
                    </div>
                </div>
            )}

            <button
                type="button"
                onClick={() => setOpen(v => !v)}
                title={badgeCount ? `${badgeCount} running process${badgeCount === 1 ? '' : 'es'} in this chat` : (showAi ? aiStatusText || 'AI is processing…' : 'Running processes')}
                style={inline ? {
                    position: 'relative',
                    width: 28, height: 28, borderRadius: 'var(--radius-sm)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: open ? 'var(--accent-primary)' : 'transparent',
                    border: `1px solid ${open ? 'var(--accent-primary)' : ((showAi || badgeCount) ? 'rgba(96,165,250,0.4)' : 'var(--border-color)')}`,
                    color: open ? '#000' : ((showAi || badgeCount) ? '#60a5fa' : 'var(--text-secondary)'),
                    cursor: 'pointer', transition: 'all 0.2s ease',
                } : {
                    position: 'relative',
                    width: 46, height: 46, borderRadius: 14,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: open ? 'rgba(96,165,250,0.18)' : 'rgba(20,20,26,0.95)',
                    border: '1px solid',
                    borderColor: open ? 'rgba(96,165,250,0.55)' : ((showAi || displayCount) ? 'rgba(96,165,250,0.4)' : 'rgba(255,255,255,0.14)'),
                    color: (showAi || displayCount) ? '#60a5fa' : '#a1a1aa',
                    cursor: 'pointer',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                    overflow: 'visible',
                    boxSizing: 'border-box',
                    transition: 'all 0.2s ease',
                }}
            >
                {showAi && displayCount === 0 ? (
                    <Activity size={inline ? 14 : 20} style={{ animation: 'deusDockPulse 1.8s infinite' }} />
                ) : (
                    <ListChecks size={inline ? 14 : 20} style={{ animation: displayCount ? 'deusDockPulse 1.8s infinite' : 'none' }} />
                )}
                {displayCount > 0 && (
                    <span style={{
                        position: 'absolute',
                        top: inline ? -2 : -3,
                        right: inline ? -2 : -3,
                        minWidth: inline ? 14 : 18,
                        height: inline ? 14 : 18,
                        padding: '0 3px',
                        borderRadius: 10,
                        background: '#ef4444',
                        color: '#fff',
                        fontSize: inline ? 9 : 10,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 2px 5px rgba(0,0,0,0.5)',
                        zIndex: 20,
                        lineHeight: 1,
                        pointerEvents: 'none'
                    }}>
                        {displayCount > 99 ? '99+' : displayCount}
                    </span>
                )}
            </button>

            <style>{`
                @keyframes deusDockPulse {
                    0%, 100% { opacity: 0.7; }
                    50% { opacity: 1; }
                }
            `}</style>
        </div>
    );
};

export default GlobalTaskDock;
