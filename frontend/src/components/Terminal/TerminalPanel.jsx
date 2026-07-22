import React, { useEffect, useRef, useState, memo } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from '@xterm/addon-fit';
import { createManagedSocket } from '../../utils/managedSocket';
import 'xterm/css/xterm.css';
import { X, Maximize2, Minimize2, Plus, ChevronDown, ChevronsDown, Minus, Copy, Bug } from 'lucide-react';

const TerminalInstance = memo(({ id, shell, currentChatId, isActive, isExpanded, fontSize }) => {
    const terminalRef = useRef(null);
    const xtermRef = useRef(null);
    const fitAddonRef = useRef(null);
    const wsRef = useRef(null);
    const isActiveRef = useRef(isActive);

    useEffect(() => {
        isActiveRef.current = isActive;
    }, [isActive]);
    
    useEffect(() => {
        if (xtermRef.current && fitAddonRef.current) {
            xtermRef.current.options.fontSize = fontSize || 13;
            setTimeout(() => {
                if (fitAddonRef.current && isActiveRef.current) {
                    try {
                        fitAddonRef.current.fit();
                        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                            wsRef.current.send(JSON.stringify({ type: 'resize', cols: xtermRef.current.cols, rows: xtermRef.current.rows }));
                        }
                    } catch(e) {}
                }
            }, 50);
        }
    }, [fontSize]);

    useEffect(() => {
        if (isActive && fitAddonRef.current && xtermRef.current) {
            setTimeout(() => {
                try {
                    fitAddonRef.current.fit();
                    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                        wsRef.current.send(JSON.stringify({ type: 'resize', cols: xtermRef.current.cols, rows: xtermRef.current.rows }));
                    }
                } catch(e) {}
            }, 50);
        }
    }, [isActive, isExpanded]);

    useEffect(() => {
        const term = new Terminal({
            theme: {
                background: '#0a0a0a',
                foreground: '#ededed',
                cursor: '#ffffff',
                cursorAccent: '#0a0a0a',
                selectionBackground: 'rgba(255, 255, 255, 0.3)'
            },
            fontFamily: '"JetBrains Mono", "Fira Code", monospace',
            fontSize: fontSize || 13,
            cursorBlink: true,
            convertEol: true,
            scrollback: 10000
        });
        
        const fitAddon = new FitAddon();
        term.loadAddon(fitAddon);
        
        term.open(terminalRef.current);
        fitAddon.fit();
        
        xtermRef.current = term;
        fitAddonRef.current = fitAddon;
        
        const paneId = `${currentChatId || 'default'}-${id}-${shell || 'powershell'}`;
        const ws = createManagedSocket(`ws://localhost:3001/api/terminal?chatId=${currentChatId || ''}&shell=${shell || 'powershell'}&paneId=${paneId}`);
        wsRef.current = ws;
        
        ws.onopen = () => {
            ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
            term.focus();
        };
        
        ws.onmessage = (event) => {
            term.write(event.data);
        };
        
        term.onData(data => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'input', data }));
            }
        });
        
        term.attachCustomKeyEventHandler((e) => {
            if (e.ctrlKey && (e.key === 'c' || e.key === 'C') && e.type === 'keydown') {
                if (term.hasSelection()) {
                    try {
                        const sel = term.getSelection();
                        if (navigator.clipboard) navigator.clipboard.writeText(sel);
                    } catch (_) {}
                    return false;
                } else {
                    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                        wsRef.current.send(JSON.stringify({ type: 'input', data: '\x03' }));
                    }
                    return false;
                }
            }
            return true;
        });

        let resizeTimeout;
        const resizeObserver = new ResizeObserver(() => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                try {
                    if (isActiveRef.current && fitAddonRef.current && wsRef.current) {
                        fitAddonRef.current.fit();
                        if (wsRef.current.readyState === WebSocket.OPEN) {
                            wsRef.current.send(JSON.stringify({ type: 'resize', cols: xtermRef.current.cols, rows: xtermRef.current.rows }));
                        }
                    }
                } catch(e) {}
            }, 50);
        });
        
        if (terminalRef.current) {
            resizeObserver.observe(terminalRef.current);
        }

        const handleTerminalCommand = (e) => {
            if (isActiveRef.current && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ type: 'input', data: e.detail.command + '\r' }));
                xtermRef.current.focus();
            }
        };

        const handleFocusAgentTerminal = () => {
            if (isActiveRef.current && xtermRef.current) {
                xtermRef.current.focus();
                xtermRef.current.scrollToBottom();
            }
        };
        
        const handleCopyTerminal = (e) => {
            if (isActiveRef.current && xtermRef.current) {
                xtermRef.current.selectAll();
                document.execCommand('copy');
                setTimeout(() => xtermRef.current.clearSelection(), 200);
            }
        };
        const handleDebugTerminal = (e) => {
            if (isActiveRef.current && xtermRef.current) {
                let text = '';
                const buffer = xtermRef.current.buffer.active;
                for (let i = 0; i < buffer.length; i++) {
                    const line = buffer.getLine(i);
                    if (line) {
                        const s = line.translateToString(true);
                        if (s.trim()) text += s + '\n';
                    }
                }
                text = text.trim();
                if (text.length > 8000) text = text.slice(-8000);
                const lineCount = text.split('\n').filter(Boolean).length;
                const formatted = `[ ${lineCount} lines from console ]\n\`\`\`\n${text}\n\`\`\``;
                window.dispatchEvent(new CustomEvent('send-debug-terminal', { detail: { text: formatted, rawText: text, lineCount } }));
            }
        };
        
        window.addEventListener('send-terminal-command', handleTerminalCommand);
        window.addEventListener('focus-agent-terminal', handleFocusAgentTerminal);
        window.addEventListener('copy-terminal', handleCopyTerminal);
        window.addEventListener('debug-terminal', handleDebugTerminal);
        
        return () => {
            resizeObserver.disconnect();
            window.removeEventListener('send-terminal-command', handleTerminalCommand);
            window.removeEventListener('focus-agent-terminal', handleFocusAgentTerminal);
            window.removeEventListener('copy-terminal', handleCopyTerminal);
            window.removeEventListener('debug-terminal', handleDebugTerminal);
            if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
                ws.close();
            }
            term.dispose();
        };
    }, []); // Run once on mount

    useEffect(() => {
        if (isActive) {
            setTimeout(() => {
                if (fitAddonRef.current && wsRef.current && xtermRef.current) {
                    try {
                        fitAddonRef.current.fit();
                        wsRef.current.send(JSON.stringify({ type: 'resize', cols: xtermRef.current.cols, rows: xtermRef.current.rows }));
                        xtermRef.current.focus();
                    } catch(e) {}
                }
            }, 50);
        }
    }, [isActive, isExpanded]);

    return (
        <div onClick={() => xtermRef.current?.focus()} style={{ display: isActive ? 'block' : 'none', flex: 1, overflow: 'hidden', padding: '8px', cursor: 'text' }}>
            <div ref={terminalRef} style={{ width: '100%', height: '100%' }} />
        </div>
    );
});

const TerminalPanel = ({ onClose, isExpanded, onToggleExpand, currentChatId, onMinimize }) => {
    const [tabs, setTabs] = useState([{ id: 1, name: 'powershell', shell: 'powershell' }]);
    const [activeTabId, setActiveTabId] = useState(1);
    const [nextId, setNextId] = useState(2);
    const [showShellMenu, setShowShellMenu] = useState(false);
    const [fontSize, setFontSize] = useState(13);

    useEffect(() => {
        // Reset terminals when switching chats so they spawn in the new directory
        setTabs([{ id: 1, name: 'powershell', shell: 'powershell' }]);
        setActiveTabId(1);
        setNextId(2);
    }, [currentChatId]);

    useEffect(() => {
        const handleOpenShell = (e) => {
            if (e.detail && e.detail.shell) {
                handleAddTab(e.detail.shell);
            }
        };
        window.addEventListener('open-terminal-shell', handleOpenShell);
        return () => window.removeEventListener('open-terminal-shell', handleOpenShell);
    }, [nextId, tabs]);

    const handleAddTab = (shellType = 'powershell') => {
        const newId = nextId;
        setTabs([...tabs, { id: newId, name: `${shellType}-${newId}`, shell: shellType }]);
        setActiveTabId(newId);
        setNextId(newId + 1);
        setShowShellMenu(false);
    };

    const handleCloseTab = (e, id) => {
        e.stopPropagation();
        if (tabs.length === 1) {
            onClose();
            return;
        }
        const newTabs = tabs.filter(t => t.id !== id);
        setTabs(newTabs);
        if (activeTabId === id) {
            setActiveTabId(newTabs[newTabs.length - 1].id);
        }
    };

    const handleCopy = () => {
        window.dispatchEvent(new CustomEvent('copy-terminal'));
    };

    const handleDebug = () => {
        window.dispatchEvent(new CustomEvent('debug-terminal'));
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg-primary)', borderTop: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', overflowX: 'auto', flex: 1 }}>
                    {tabs.map(tab => (
                        <div 
                            key={tab.id}
                            onClick={() => setActiveTabId(tab.id)}
                            style={{
                                padding: '6px 12px',
                                display: 'flex', alignItems: 'center', gap: '8px',
                                background: activeTabId === tab.id ? 'var(--bg-primary)' : 'transparent',
                                borderRight: '1px solid var(--border-color)',
                                cursor: 'pointer',
                                fontSize: '11px', textTransform: 'uppercase', fontWeight: 600,
                                color: activeTabId === tab.id ? 'var(--text-primary)' : 'var(--text-muted)'
                            }}
                        >
                            {tab.name}
                            <button onClick={(e) => handleCloseTab(e, tab.id)} style={{ color: 'var(--text-muted)', padding: '2px', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                                <X size={12} />
                            </button>
                        </div>
                    ))}
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <button onClick={() => handleAddTab('bash')} style={{ padding: '6px 8px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                            <Plus size={14} />
                        </button>
                        <button onClick={() => setShowShellMenu(!showShellMenu)} style={{ padding: '6px 4px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                            <ChevronDown size={12} />
                        </button>
                        {showShellMenu && (
                            <div style={{ position: 'absolute', top: '100%', left: 0, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '4px', zIndex: 100, display: 'flex', flexDirection: 'column', minWidth: '120px', boxShadow: '0 4px 6px rgba(0,0,0,0.3)' }}>
                                {['powershell', 'cmd', 'wsl', 'bash'].map(s => (
                                    <button 
                                        key={s} 
                                        onClick={() => handleAddTab(s)}
                                        style={{ padding: '8px 12px', textAlign: 'left', fontSize: '11px', color: 'var(--text-secondary)', background: 'transparent', border: 'none', borderBottom: '1px solid var(--border-color)', cursor: 'pointer', textTransform: 'capitalize' }}
                                    >
                                        {s}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', padding: '0 12px', alignItems: 'center' }}>
                    <button onClick={handleDebug} title="Debug output with AI" style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                        <Bug size={14} />
                    </button>
                    <button onClick={handleCopy} title="Copy Output" style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                        <Copy size={14} />
                    </button>
                    <div style={{ width: '1px', height: '14px', background: 'var(--border-color)', margin: '0 4px' }} />
                    <button onClick={() => setFontSize(Math.max(8, fontSize - 1))} title="Decrease Font Size" style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                        <Minus size={14} />
                    </button>
                    <button onClick={() => setFontSize(Math.min(24, fontSize + 1))} title="Increase Font Size" style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                        <Plus size={14} />
                    </button>
                    <div style={{ width: '1px', height: '14px', background: 'var(--border-color)', margin: '0 4px' }} />
                    {onMinimize && (
                        <button onClick={onMinimize} title="Minimize to background (keeps running)" style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                            <ChevronsDown size={14} />
                        </button>
                    )}
                    <button onClick={onToggleExpand} title="Toggle Expand" style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                        {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    </button>
                    <button onClick={onClose} title="Close Terminal" style={{ color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}><X size={14} /></button>
                </div>
            </div>
            
            {tabs.map(tab => (
                <TerminalInstance 
                    key={`${currentChatId}-${tab.id}`} 
                    id={tab.id} 
                    shell={tab.shell}
                    currentChatId={currentChatId} 
                    isActive={activeTabId === tab.id}
                    isExpanded={isExpanded}
                    fontSize={fontSize}
                />
            ))}
        </div>
    );
};

export default TerminalPanel;
