import React, { useState, useEffect } from 'react';
import { Terminal, Clock, Play } from 'lucide-react';

const CommandHistory = ({ currentChatId }) => {
  const [commands, setCommands] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!currentChatId) {
      setCommands([]);
      return;
    }
    
    const fetchCommands = async () => {
      setLoading(true);
      try {
        const res = await fetch(`http://localhost:3001/api/chats/${currentChatId}/commands`);
        const data = await res.json();
        setCommands(data.commands || []);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    };

    fetchCommands();
  }, [currentChatId]);

  if (!currentChatId) {
    return (
      <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <Terminal size={32} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
        <div style={{ fontSize: '14px', fontWeight: 500, marginBottom: '6px' }}>No Chat Selected</div>
        <div style={{ fontSize: '12px', lineHeight: '1.4' }}>Select a conversation to view the commands that the agent executed during it.</div>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: '20px' }}>
      <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginBottom: '12px', paddingLeft: '4px' }}>
        Executed Commands
      </div>
      
      {loading ? (
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', paddingLeft: '4px' }}>Loading...</div>
      ) : commands.length === 0 ? (
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', paddingLeft: '4px' }}>No commands found in this chat.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {commands.map((cmd, idx) => {
            const timeStr = cmd.time ? new Date(cmd.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Unknown time';
            
            return (
              <div key={idx} style={{ background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)', padding: '10px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', color: 'var(--text-muted)', fontSize: '11px' }}>
                  <Clock size={12} />
                  <span>{timeStr}</span>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                  <Play size={12} style={{ color: 'var(--accent-primary)', marginTop: '4px', flexShrink: 0 }} />
                  <code style={{ fontSize: '12px', color: 'var(--text-primary)', wordBreak: 'break-all', fontFamily: 'monospace' }}>
                    {cmd.command}
                  </code>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CommandHistory;
