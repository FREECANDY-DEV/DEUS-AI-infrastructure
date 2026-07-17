import React, { useState, useEffect, useCallback } from 'react';
import { Square, ChevronDown, ChevronRight, Terminal, Ban } from 'lucide-react';

const API = 'http://localhost:3001';

function formatElapsed(startTime) {
    if (!startTime) return '';
    const ms = Date.now() - new Date(startTime).getTime();
    if (Number.isNaN(ms) || ms < 0) return '';
    const s = Math.floor(ms / 1000);
    if (s < 60) return `${s}s`;
    return `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** Short label for the process row (Cursor-style). */
function processTitle(command) {
    if (!command) return 'terminal';
    const raw = String(command).trim().replace(/\s+/g, ' ');
    // Prefer script basename if powershell -File "..."
    const fileMatch = raw.match(/-File\s+"([^"]+)"/i) || raw.match(/-File\s+'([^']+)'/i);
    if (fileMatch) {
        const base = fileMatch[1].split(/[/\\]/).pop();
        return base || raw.slice(0, 64);
    }
    if (raw.length <= 72) return raw;
    return raw.slice(0, 72) + '…';
}

/**
 * Always-visible Cursor-style background terminals panel for the current chat.
 * Sits directly above the Coder / input toolbar.
 */
const ChatProcessManager = ({ chatId }) => {
    const [tasks, setTasks] = useState([]);
    const [isExpanded, setIsExpanded] = useState(true);
    const [, setNow] = useState(Date.now());

    const refresh = useCallback(() => {
        if (!chatId) {
            setTasks([]);
            return;
        }
        fetch(`${API}/api/tasks?chatId=${encodeURIComponent(chatId)}`)
            .then(res => res.json())
            .then(data => setTasks(Array.isArray(data) ? data.filter(t => t.status === 'running') : []))
            .catch(() => {});
    }, [chatId]);

    useEffect(() => {
        refresh();
    }, [chatId, refresh]);

    useEffect(() => {
        if (!chatId) return undefined;
        const tick = setInterval(() => setNow(Date.now()), 1000);
        const poll = setInterval(refresh, 2500);
        let ws;
        try {
            ws = new WebSocket(`ws://localhost:3001/api/task-events`);
            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'task-started') {
                        if (!data.payload || String(data.payload.chatId) !== String(chatId)) return;
                        setTasks(prev => {
                            const exists = prev.some(t => t.id === data.payload.id);
                            if (exists) return prev.map(t => t.id === data.payload.id ? { ...t, ...data.payload } : t);
                            return [{ ...data.payload, status: 'running' }, ...prev];
                        });
                        setIsExpanded(true);
                    } else if (data.type === 'task-stopped' || data.type === 'tool-stopped') {
                        const id = data.payload?.id || (data.payload?.toolCallId ? `agent-${data.payload.toolCallId}` : null);
                        if (!id) return;
                        if (data.payload?.chatId != null && String(data.payload.chatId) !== String(chatId)) return;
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

    const killTask = async (id, e) => {
        e?.stopPropagation?.();
        try {
            await fetch(`${API}/api/tasks/${encodeURIComponent(id)}/kill`, { method: 'POST' });
            setTasks(prev => prev.filter(t => t.id !== id));
        } catch (_) {}
    };

    const killAll = async (e) => {
        e?.stopPropagation?.();
        if (!chatId) return;
        try {
            await fetch(`${API}/api/tasks/kill-all?chatId=${encodeURIComponent(chatId)}`, { method: 'POST' });
            setTasks([]);
        } catch (_) {}
    };

    // Always visible above Coder so the control is discoverable (Cursor-style).
    const count = tasks.length;
    const disabled = !chatId;

    return (
        <div
            data-testid="chat-process-manager"
            style={{
                border: '1px solid var(--border-color, rgba(255,255,255,0.1))',
                borderRadius: 'var(--radius-md, 8px)',
                background: 'var(--bg-secondary, rgba(20,20,22,0.95))',
                overflow: 'hidden',
                flexShrink: 0,
                opacity: disabled ? 0.72 : 1,
            }}
        >
            <div
                role="button"
                tabIndex={0}
                onClick={() => { if (!disabled) setIsExpanded(v => !v); }}
                onKeyDown={(e) => {
                    if (disabled) return;
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsExpanded(v => !v); }
                }}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    cursor: disabled ? 'default' : 'pointer',
                    userSelect: 'none',
                    color: 'var(--text-secondary, #a1a1aa)',
                }}
            >
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <Terminal size={13} color={count ? '#60a5fa' : 'currentColor'} />
                <span style={{
                    flex: 1,
                    fontSize: 12,
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                    color: 'var(--text-primary, #e4e4e7)',
                }}>
                    {disabled
                        ? 'Background terminals'
                        : `${count} background ${count === 1 ? 'terminal' : 'terminals'}`}
                </span>
                {!disabled && count > 0 && (
                    <button
                        type="button"
                        onClick={killAll}
                        title="Stop all in this chat"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 4,
                            border: '1px solid rgba(248,113,113,0.4)',
                            background: 'transparent',
                            color: '#f87171',
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        <Ban size={11} /> Stop all
                    </button>
                )}
            </div>

            {isExpanded && (
                <div style={{ borderTop: '1px solid var(--border-color, rgba(255,255,255,0.08))' }}>
                    {disabled ? (
                        <div style={{
                            padding: '10px 12px',
                            fontSize: 11,
                            color: 'var(--text-muted, #71717a)',
                            lineHeight: 1.4,
                        }}>
                            Select or create a chat — processes from that conversation will appear here.
                        </div>
                    ) : count === 0 ? (
                        <div style={{
                            padding: '10px 12px',
                            fontSize: 11,
                            color: 'var(--text-muted, #71717a)',
                            lineHeight: 1.4,
                        }}>
                            No running processes in this chat. When the agent starts a command, it will appear here — you can stop it anytime.
                        </div>
                    ) : (
                        <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                            {tasks.map(task => (
                                <div
                                    key={task.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        padding: '8px 10px 8px 12px',
                                        borderTop: '1px solid rgba(255,255,255,0.04)',
                                    }}
                                >
                                    <Terminal size={13} style={{ flexShrink: 0, color: '#93c5fd', opacity: 0.9 }} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{
                                            fontSize: 12,
                                            color: 'var(--text-primary, #e4e4e7)',
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                        }} title={task.command}>
                                            {processTitle(task.command)}
                                        </div>
                                        <div style={{ fontSize: 10, color: 'var(--text-muted, #71717a)', marginTop: 2 }}>
                                            {(task.source === 'agent' || task.kind === 'agent') ? 'Agent' : 'Script'}
                                            {task.pid ? ` · pid ${task.pid}` : ''}
                                            {task.startTime ? ` · ${formatElapsed(task.startTime)}` : ''}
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
                                            background: 'rgba(248,113,113,0.08)',
                                            border: '1px solid rgba(248,113,113,0.35)',
                                            color: '#f87171',
                                            borderRadius: 5,
                                            fontSize: 11,
                                            fontWeight: 650,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <Square size={9} fill="currentColor" /> Stop
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ChatProcessManager;
