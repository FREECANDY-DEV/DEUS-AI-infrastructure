import React, { useState, useEffect } from 'react';
import { Activity, X, TerminalSquare } from 'lucide-react';

const ActiveTasks = () => {
    const [tasks, setTasks] = useState([]);
    const [isExpanded, setIsExpanded] = useState(true);

    useEffect(() => {
        // Fetch initial tasks
        fetch('http://localhost:3001/api/tasks')
            .then(res => res.json())
            .then(data => {
                // Filter out non-running tasks for cleaner UI initially, or keep all
                setTasks(data);
            })
            .catch(console.error);

        let ws = new WebSocket('ws://localhost:3001/api/task-events');
        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'task-started') {
                    setTasks(prev => [...prev, data.payload]);
                } else if (data.type === 'task-stopped') {
                    setTasks(prev => prev.map(t => t.id === data.payload.id ? { ...t, status: data.payload.status } : t));
                    // Optionally remove killed tasks after a few seconds
                    setTimeout(() => {
                        setTasks(prev => prev.filter(t => t.id !== data.payload.id));
                    }, 5000);
                }
            } catch (e) {}
        };
        
        return () => ws.close();
    }, []);

    const killTask = async (id) => {
        try {
            await fetch(`http://localhost:3001/api/tasks/${id}/kill`, { method: 'POST' });
            setTasks(prev => prev.filter(t => t.id !== id));
        } catch(e) {
            console.error('Failed to kill task', e);
        }
    };

    if (tasks.length === 0) return null; // Hide if no tasks

    return (
        <div style={{ marginTop: '16px' }}>
            <div 
                onClick={() => setIsExpanded(!isExpanded)}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', cursor: 'pointer', userSelect: 'none' }}
            >
                <Activity size={14} color="var(--accent-color)" style={{ animation: 'pulse 2s infinite' }} />
                Active Tasks ({tasks.filter(t => t.status === 'running').length})
            </div>
            {isExpanded && (
                <div style={{ padding: '4px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {tasks.map(task => (
                        <div key={task.id} style={{ display: 'flex', flexDirection: 'column', padding: '8px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>{task.id}</span>
                                {task.status === 'running' ? (
                                    <span style={{ fontSize: '10px', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)' }} />
                                        Running
                                    </span>
                                ) : (
                                    <span style={{ fontSize: '10px', color: 'var(--danger)' }}>{task.status}</span>
                                )}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', wordBreak: 'break-all', marginBottom: '8px' }}>
                                $ {task.command}
                            </div>
                            {task.status === 'running' && (
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <button onClick={() => killTask(task.id)} style={{ flex: 1, padding: '4px 8px', background: 'rgba(255, 95, 86, 0.1)', color: 'var(--danger)', border: '1px solid rgba(255, 95, 86, 0.2)', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.background = 'rgba(255, 95, 86, 0.2)'} onMouseOut={e => e.currentTarget.style.background = 'rgba(255, 95, 86, 0.1)'}>
                                        <X size={12} /> Kill
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
            <style>{`
                @keyframes pulse {
                    0% { opacity: 0.6; }
                    50% { opacity: 1; }
                    100% { opacity: 0.6; }
                }
            `}</style>
        </div>
    );
};

export default ActiveTasks;
