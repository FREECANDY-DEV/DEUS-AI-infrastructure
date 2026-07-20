import React, { useState, useEffect, useCallback } from 'react';
import { createManagedSocket } from '../../utils/managedSocket';
import { Square, ChevronDown, ChevronRight, Loader, FileCode2, Activity, Ban, TerminalSquare } from 'lucide-react';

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
 * Unified activity panel above the chat prompt: AI process + running tasks.
 * Hidden entirely when idle (no AI run, no running tasks).
 */
const RunningTasks = ({
    chatId,
    aiLoading = false,
    aiStatusText = '',
    aiFileNames = [],
    onStopAi,
}) => {
    const [tasks, setTasks] = useState([]);
    const [isExpanded, setIsExpanded] = useState(true);
    const [, setNow] = useState(Date.now());

    const refresh = useCallback(() => {
        const url = chatId
            ? `${API}/api/tasks?chatId=${encodeURIComponent(chatId)}`
            : `${API}/api/tasks`;
        fetch(url)
            .then(res => res.json())
            .then(data => setTasks(
                Array.isArray(data)
                    ? data.filter(t => t.status === 'running')
                    : []
            ))
            .catch(() => {});
    }, [chatId]);

    useEffect(() => {
        refresh();
    }, [chatId, refresh]);

    useEffect(() => {
        const tick = setInterval(() => setNow(Date.now()), 1000);
        const poll = setInterval(refresh, 2500);
        let ws;
        try {
            ws = createManagedSocket('ws://localhost:3001/api/task-events');
            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'task-started') {
                        if (chatId && data.payload?.chatId != null && String(data.payload.chatId) !== String(chatId)) return;
                        setTasks(prev => {
                            const exists = prev.some(t => t.id === data.payload.id);
                            if (exists) return prev.map(t => t.id === data.payload.id ? { ...t, ...data.payload } : t);
                            return [{ ...data.payload, status: 'running' }, ...prev];
                        });
                        setIsExpanded(true);
                    } else if (data.type === 'task-stopped' || data.type === 'tool-stopped') {
                        const id = data.payload?.id || (data.payload?.toolCallId ? `agent-${data.payload.toolCallId}` : null);
                        if (!id) return;
                        if (chatId && data.payload?.chatId != null && String(data.payload.chatId) !== String(chatId)) return;
                        setTasks(prev => prev.filter(t => t.id !== id));
                    }
                } catch (_) {}
            };
        } catch (_) {}
        return () => {
            clearInterval(tick);
            clearInterval(poll);
            if (ws) ws.close();
        };
    }, [chatId, refresh]);

    useEffect(() => {
        if (aiLoading) setIsExpanded(true);
    }, [aiLoading]);

    const killTask = async (id, e) => {
        e?.stopPropagation?.();
        const task = tasks.find(t => t.id === id);
        try {
            const res = await fetch(`${API}/api/tasks/${encodeURIComponent(id)}/kill`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                body: JSON.stringify({
                    pid: task?.pid || null,
                    command: task?.command || '',
                    chatId: chatId || null,
                }),
            });
            if (!res.ok) {
                await fetch(`${API}/api/chat/stop`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                    body: JSON.stringify({ chatId }),
                }).catch(() => {});
            }
            setTasks(prev => prev.filter(t => t.id !== id));
        } catch (_) {
            setTasks(prev => prev.filter(t => t.id !== id));
        }
    };

    const killAll = async (e) => {
        e?.stopPropagation?.();
        try {
            if (chatId) {
                await fetch(`${API}/api/chat/stop`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                    body: JSON.stringify({ chatId }),
                });
            }
            const killUrl = chatId
                ? `${API}/api/tasks/kill-all?chatId=${encodeURIComponent(chatId)}&forceAll=1`
                : `${API}/api/tasks/kill-all?forceAll=1`;
            await fetch(killUrl, { method: 'POST' });
            setTasks([]);
            onStopAi?.();
        } catch (_) {
            setTasks([]);
            onStopAi?.();
        }
    };

    const count = tasks.length;
    const showAi = !!aiLoading;
    const visible = showAi || count > 0;
    if (!visible) return null;

    const headerLabel = showAi && count === 0
        ? (aiStatusText || 'AI is working…')
        : 'Running';

    return (
        <div
            data-testid="running-tasks"
            className="deus-running-tasks"
            style={{
                border: '1px solid rgba(255,255,255,0.07)',
                borderRadius: 7,
                background: 'rgba(0,0,0,0.3)',
                overflow: 'hidden',
                flexShrink: 0,
            }}
        >
            <div
                role="button"
                tabIndex={0}
                onClick={() => setIsExpanded(v => !v)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsExpanded(v => !v); }
                }}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '5px 8px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    color: 'var(--text-secondary, #a1a1aa)',
                    fontSize: 10.5,
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                }}
            >
                {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                {showAi && count === 0
                    ? <Loader size={12} style={{ color: '#22d3ee', animation: 'spin 1.5s linear infinite' }} />
                    : <Activity size={12} color="#60a5fa" style={{ animation: count ? 'deusPulse 1.6s infinite' : 'none' }} />}
                <span style={{
                    color: 'var(--text-primary, #e4e4e7)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    textAlign: 'left',
                }}>
                    {headerLabel}
                </span>
                {count > 0 && (
                    <span style={{
                        fontSize: 9.5, fontWeight: 700, color: '#60a5fa',
                        background: 'rgba(96,165,250,0.14)', borderRadius: 20,
                        padding: '0px 6px', lineHeight: '15px', minWidth: 16, textAlign: 'center',
                    }}>
                        {count}
                    </span>
                )}
                <span style={{ flex: 1 }} />
                {(showAi || count > 0) && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            if (showAi && count === 0) onStopAi?.();
                            else killAll(e);
                        }}
                        title={showAi && count === 0 ? 'Stop AI task' : 'Stop all running tasks'}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '1px 6px',
                            borderRadius: 4,
                            border: '1px solid rgba(248,113,113,0.3)',
                            background: 'transparent',
                            color: '#f87171',
                            fontSize: 9.5,
                            fontWeight: 650,
                            cursor: 'pointer',
                            letterSpacing: 0,
                        }}
                    >
                        <Ban size={10} />
                        {showAi && count === 0 ? 'Stop' : 'Stop all'}
                    </button>
                )}
            </div>

            {isExpanded && (
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', maxHeight: 260, overflowY: 'auto' }}>
                    {showAi && (
                        <div style={{
                            padding: '8px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            borderBottom: count > 0 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                        }}>
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                fontSize: 11,
                                color: '#67e8f9',
                                fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                textTransform: 'none',
                                letterSpacing: 0,
                                fontWeight: 500,
                            }}>
                                <Loader size={11} style={{ animation: 'spin 1.5s linear infinite' }} />
                                <span>{aiStatusText || 'AI is processing…'}</span>
                            </div>
                            {aiFileNames.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                    {aiFileNames.slice(0, 12).map((name, i) => (
                                        <span
                                            key={`${name}-${i}`}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                background: 'rgba(74, 222, 128, 0.12)',
                                                color: '#4ade80',
                                                padding: '2px 7px',
                                                borderRadius: 4,
                                                fontSize: 10,
                                                fontWeight: 650,
                                                fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                            }}
                                        >
                                            <FileCode2 size={10} />
                                            {name}
                                        </span>
                                    ))}
                                    {aiFileNames.length > 12 && (
                                        <span style={{ fontSize: 10, color: '#71717a' }}>+{aiFileNames.length - 12}</span>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {tasks.map(task => (
                        <div
                            key={task.id}
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 8,
                                padding: '8px 10px',
                                borderBottom: '1px solid rgba(255,255,255,0.04)',
                            }}
                        >
                            <TerminalSquare size={14} style={{ marginTop: 2, flexShrink: 0, color: '#93c5fd' }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 2 }}>
                                    <span style={{
                                        fontSize: 9,
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.06em',
                                        color: task.source === 'agent' || task.kind === 'agent' ? '#c4b5fd' : '#67e8f9',
                                        fontWeight: 700,
                                    }}>
                                        {sourceLabel(task.source, task.kind)}
                                    </span>
                                    {task.pid ? (
                                        <span style={{ fontSize: 9, color: '#52525b', fontFamily: 'var(--font-mono, monospace)' }}>
                                            pid {task.pid}
                                        </span>
                                    ) : null}
                                    <span style={{ fontSize: 9, color: '#71717a', marginLeft: 'auto' }}>
                                        {formatElapsed(task.startTime)}
                                    </span>
                                </div>
                                <div style={{
                                    fontSize: 11,
                                    color: '#e4e4e7',
                                    fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                    wordBreak: 'break-all',
                                    lineHeight: 1.35,
                                }}>
                                    {task.command}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={(e) => killTask(task.id, e)}
                                title="Stop"
                                style={{
                                    flexShrink: 0,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '4px 8px',
                                    background: 'rgba(248,113,113,0.1)',
                                    border: '1px solid rgba(248,113,113,0.3)',
                                    color: '#f87171',
                                    borderRadius: 5,
                                    fontSize: 10,
                                    fontWeight: 650,
                                    cursor: 'pointer',
                                }}
                            >
                                <Square size={10} fill="currentColor" /> Stop
                            </button>
                        </div>
                    ))}
                </div>
            )}

            <style>{`
                @keyframes deusPulse {
                    0%, 100% { opacity: 0.55; }
                    50% { opacity: 1; }
                }
            `}</style>
        </div>
    );
};

export default RunningTasks;
