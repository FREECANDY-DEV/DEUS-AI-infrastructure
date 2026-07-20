import React, { useState, useEffect, useCallback } from 'react';
import { createManagedSocket } from '../../utils/managedSocket';
import { Activity, Square, ChevronDown, ChevronRight, TerminalSquare, Ban } from 'lucide-react';

const API = 'http://localhost:3001';

function formatElapsed(startTime) {
    if (!startTime) return '';
    const ms = Date.now() - new Date(startTime).getTime();
    if (Number.isNaN(ms) || ms < 0) return '';
    const s = Math.floor(ms / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${rem}s`;
}

function sourceLabel(source, kind) {
    if (kind === 'agent' || source === 'agent') return 'Agent';
    if (source === 'script') return 'Script';
    return 'Task';
}

/**
 * Sidebar panel for agent / script / running tasks.
 */
const ActiveTasks = () => {
    const [tasks, setTasks] = useState([]);
    const [isExpanded, setIsExpanded] = useState(true);
    const [now, setNow] = useState(Date.now());

    const refresh = useCallback(() => {
        fetch(`${API}/api/tasks`)
            .then(res => res.json())
            .then(data => setTasks(Array.isArray(data) ? data : []))
            .catch(() => {});
    }, []);

    useEffect(() => {
        refresh();
        const tick = setInterval(() => setNow(Date.now()), 1000);
        const poll = setInterval(refresh, 4000);

        let ws;
        try {
            ws = createManagedSocket(`ws://localhost:3001/api/task-events`);
            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'task-started') {
                        setTasks(prev => {
                            const exists = prev.some(t => t.id === data.payload.id);
                            if (exists) {
                                return prev.map(t => t.id === data.payload.id ? { ...t, ...data.payload } : t);
                            }
                            return [data.payload, ...prev];
                        });
                        setIsExpanded(true);
                    } else if (data.type === 'task-stopped' || data.type === 'tool-stopped') {
                        const id = data.payload.id || (data.payload.toolCallId ? `agent-${data.payload.toolCallId}` : null);
                        if (!id) return;
                        setTasks(prev => prev.map(t =>
                            t.id === id ? { ...t, status: data.payload.status || 'stopped' } : t
                        ));
                        setTimeout(() => {
                            setTasks(prev => prev.filter(t => t.id !== id || t.status === 'running'));
                        }, 4000);
                    }
                } catch (_) {}
            };
            ws.onclose = () => setTimeout(refresh, 1000);
        } catch (_) {}

        return () => {
            clearInterval(tick);
            clearInterval(poll);
            if (ws) ws.close();
        };
    }, [refresh]);

    const killTask = async (id) => {
        const task = tasks.find(t => t.id === id);
        try {
            await fetch(`${API}/api/tasks/${encodeURIComponent(id)}/kill`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pid: task?.pid || null, command: task?.command || '' }),
            });
            setTasks(prev => prev.filter(t => t.id !== id));
        } catch (e) {
            console.error('Failed to kill task', e);
        }
    };

    const killAll = async () => {
        try {
            await fetch(`${API}/api/tasks/kill-all?forceAll=1`, { method: 'POST' });
            setTasks([]);
        } catch (e) {
            console.error('Failed to kill all', e);
        }
    };

    const running = tasks.filter(t => t.status === 'running');
    // silence unused now lint by referencing in render via formatElapsed which uses Date.now;
    void now;

    if (running.length === 0 && tasks.length === 0) return null;

    return (
        <div className="deus-running-tasks" data-testid="sidebar-running-tasks" style={{
            margin: '8px 10px 12px',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 8,
            background: 'rgba(0,0,0,0.35)',
            overflow: 'hidden',
        }}>
            <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary, #a1a1aa)',
                    cursor: 'pointer',
                    fontSize: 11,
                    fontWeight: 650,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                }}
            >
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <Activity size={13} color="#60a5fa" style={{ animation: running.length ? 'deusPulse 1.6s infinite' : 'none' }} />
                <span style={{ flex: 1, textAlign: 'left' }}>
                    {running.length === 1 ? '1 running task' : `${running.length} running tasks`}
                </span>
                {running.length > 0 && (
                    <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => { e.stopPropagation(); killAll(); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); killAll(); } }}
                        title="Stop all"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 7px',
                            borderRadius: 4,
                            border: '1px solid rgba(248,113,113,0.35)',
                            color: '#f87171',
                            fontSize: 10,
                        }}
                    >
                        <Ban size={11} /> Stop all
                    </span>
                )}
            </button>

            {isExpanded && (
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', maxHeight: 260, overflowY: 'auto' }}>
                    {tasks.length === 0 && (
                        <div style={{ padding: '10px 12px', fontSize: 11, color: '#71717a' }}>No running tasks</div>
                    )}
                    {tasks.map(task => {
                        const isRunning = task.status === 'running';
                        return (
                            <div
                                key={task.id}
                                style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: 8,
                                    padding: '8px 10px',
                                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                                    opacity: isRunning ? 1 : 0.55,
                                }}
                            >
                                <TerminalSquare size={14} style={{ marginTop: 2, flexShrink: 0, color: isRunning ? '#93c5fd' : '#71717a' }} />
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
                                            {isRunning ? formatElapsed(task.startTime) : task.status}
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
                                {isRunning && (
                                    <button
                                        type="button"
                                        title="Stop process"
                                        onClick={() => killTask(task.id)}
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
                                )}
                            </div>
                        );
                    })}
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

export default ActiveTasks;
