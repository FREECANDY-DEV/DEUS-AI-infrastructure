import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Folder, Plus, Trash2, Edit2, ChevronDown, ChevronRight, GripVertical } from 'lucide-react';

// Module-level tracking for drag state — more reliable than dataTransfer
let _dragState = { chatId: null, targetFolderId: null };

const ChatHistory = ({ onSelectChat, currentChatId }) => {
    const [data, setData] = useState({ folders: [], chats: [] });
    const [hoverFolder, setHoverFolder] = useState(null);
    const [hoverChat, setHoverChat] = useState(null);
    const [dragOverFolder, setDragOverFolder] = useState(null);
    const [openFolders, setOpenFolders] = useState({});
    const [draggingChatId, setDraggingChatId] = useState(null);
    const dragCounterRef = useRef({});

    const fetchChats = async () => {
        try {
            const res = await fetch('http://localhost:3001/api/chats');
            const result = await res.json();
            setData(result);
            
            if (Object.keys(openFolders).length === 0) {
                const initialOpen = {};
                result.folders.forEach(f => initialOpen[f.id] = true);
                setOpenFolders(initialOpen);
            }
        } catch(e) { console.error(e); }
    };

    useEffect(() => { 
        fetchChats(); 
        const handleChatHistoryChanged = () => fetchChats();
        window.addEventListener('chat-history-changed', handleChatHistoryChanged);
        return () => window.removeEventListener('chat-history-changed', handleChatHistoryChanged);
    }, []);

    const toggleFolder = (id) => {
        setOpenFolders(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const notifyHistoryChanged = () => {
        fetchChats();
        window.dispatchEvent(new CustomEvent('chat-history-changed'));
    };

    const handleCreateChat = async () => {
        const title = prompt("Enter chat title:");
        if (title) {
            try {
                const res = await fetch('http://localhost:3001/api/chats', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title, folderId: 'default' })
                });
                const newChat = await res.json();
                notifyHistoryChanged();
                onSelectChat(newChat.id);
            } catch(e) { console.error(e); }
        }
    };

    const handleCreateFolder = async () => {
        const name = prompt("Enter folder name:");
        if (name) {
            try {
                await fetch('http://localhost:3001/api/chats/folders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name })
                });
                notifyHistoryChanged();
            } catch(e) { console.error(e); }
        }
    };
    
    const handleEditFolder = async (e, folder) => {
        e.stopPropagation();
        const name = prompt("Enter new folder name:", folder.name);
        if (name && name !== folder.name) {
            try {
                await fetch(`http://localhost:3001/api/chats/folders/${folder.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name })
                });
                notifyHistoryChanged();
            } catch(e) { console.error(e); }
        }
    };

    const handleDeleteFolder = async (e, folder) => {
        e.stopPropagation();
        if (folder.id === 'default') {
            alert('Cannot delete default folder.');
            return;
        }
        if (window.confirm(`Delete folder "${folder.name}"? Chats inside will be moved to default.`)) {
            setData(prev => ({
                ...prev,
                folders: prev.folders.filter(f => f.id !== folder.id),
                chats: prev.chats.map(c => c.folderId === folder.id ? { ...c, folderId: 'default' } : c)
            }));
            try {
                await fetch(`http://localhost:3001/api/chats/folders/${folder.id}`, { method: 'DELETE' });
                notifyHistoryChanged();
            } catch(e) { console.error(e); }
        }
    };

    const handleEditChat = async (e, chat) => {
        e.stopPropagation();
        const title = prompt("Enter new chat title:", chat.title);
        if (title && title !== chat.title) {
            try {
                await fetch(`http://localhost:3001/api/chats/${chat.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title })
                });
                notifyHistoryChanged();
            } catch(e) { console.error(e); }
        }
    };

    const handleDeleteChat = async (e, chat) => {
        e.stopPropagation();
        if (window.confirm(`Are you sure you want to delete the chat "${chat.title}" AND all its project files? This action cannot be undone.`)) {
            setData(prev => ({ ...prev, chats: prev.chats.filter(c => c.id !== chat.id) }));
            try {
                await fetch(`http://localhost:3001/api/chats/${chat.id}`, { method: 'DELETE' });
                if (currentChatId === chat.id) onSelectChat(null);
                notifyHistoryChanged();
            } catch(e) { console.error(e); }
        }
    };

    const handleMoveChat = async (chatId, newFolderId) => {
        try {
            const res = await fetch(`http://localhost:3001/api/chats/${chatId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folderId: newFolderId })
            });
            if (!res.ok) {
                console.error('Move failed:', res.status);
                return;
            }
            notifyHistoryChanged();
        } catch(e) { console.error('Move error:', e); }
    };

    // ===== DRAG & DROP using module-level state + dragend approach =====
    
    const handleDragStart = (e, chatId) => {
        _dragState = { chatId, targetFolderId: null };
        setDraggingChatId(chatId);
        e.dataTransfer.effectAllowed = 'move';
        
        // Custom drag ghost
        const ghost = document.createElement('div');
        const chat = data.chats.find(c => c.id === chatId);
        ghost.textContent = chat ? `💬 ${chat.title}` : 'Chat';
        ghost.style.cssText = 'position:fixed;top:-1000px;left:-1000px;padding:8px 14px;background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.4);border-radius:8px;color:#10b981;font-size:12px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,0.4);pointer-events:none;white-space:nowrap;z-index:99999;';
        document.body.appendChild(ghost);
        e.dataTransfer.setDragImage(ghost, 0, 0);
        requestAnimationFrame(() => document.body.removeChild(ghost));
    };

    const handleDragEnd = async () => {
        // On dragend, perform the move using the tracked target folder
        const { chatId, targetFolderId } = _dragState;
        
        if (chatId && targetFolderId) {
            const chat = data.chats.find(c => c.id === chatId);
            if (chat && chat.folderId !== targetFolderId) {
                await handleMoveChat(chatId, targetFolderId);
            }
        }
        
        // Reset everything
        _dragState = { chatId: null, targetFolderId: null };
        setDraggingChatId(null);
        setDragOverFolder(null);
        dragCounterRef.current = {};
    };

    const handleFolderDragEnter = (e, folderId) => {
        e.preventDefault();
        if (!dragCounterRef.current[folderId]) dragCounterRef.current[folderId] = 0;
        dragCounterRef.current[folderId]++;
        setDragOverFolder(folderId);
        // Track the target folder in module-level state
        _dragState.targetFolderId = folderId;
        // Auto-open folder
        if (!openFolders[folderId]) {
            setOpenFolders(prev => ({ ...prev, [folderId]: true }));
        }
    };

    const handleFolderDragLeave = (e, folderId) => {
        if (!dragCounterRef.current[folderId]) dragCounterRef.current[folderId] = 0;
        dragCounterRef.current[folderId]--;
        if (dragCounterRef.current[folderId] <= 0) {
            dragCounterRef.current[folderId] = 0;
            if (dragOverFolder === folderId) {
                setDragOverFolder(null);
            }
            // Clear target if we left this folder
            if (_dragState.targetFolderId === folderId) {
                _dragState.targetFolderId = null;
            }
        }
    };

    const handleFolderDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    // Also keep a drop handler as a secondary mechanism
    const handleFolderDrop = (e, folderId) => {
        e.preventDefault();
        e.stopPropagation();
        
        const chatId = _dragState.chatId;
        if (chatId) {
            const chat = data.chats.find(c => c.id === chatId);
            if (chat && chat.folderId !== folderId) {
                handleMoveChat(chatId, folderId);
            }
        }
        
        // Reset
        _dragState = { chatId: null, targetFolderId: null };
        setDragOverFolder(null);
        setDraggingChatId(null);
        dragCounterRef.current = {};
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <style>{`
                @keyframes dropPulse {
                    0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.3); }
                    50% { box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.1); }
                    100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.3); }
                }
            `}</style>
            <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={handleCreateChat} style={{ flex: 1, padding: '8px', background: 'var(--accent-primary)', color: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', fontSize: '12px', fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                    <Plus size={14} /> New Chat
                </button>
                <button onClick={handleCreateFolder} style={{ flex: 1, padding: '8px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', borderRadius: 'var(--radius-sm)', fontSize: '12px', fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                    <Folder size={14} /> New Folder
                </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {data.folders.map(folder => {
                    const isDropTarget = dragOverFolder === folder.id && draggingChatId;
                    const folderChats = data.chats.filter(c => c.folderId === folder.id && !c.parentChatId);
                    
                    return (
                        <div 
                            key={folder.id}
                            onDragEnter={(e) => handleFolderDragEnter(e, folder.id)}
                            onDragOver={handleFolderDragOver}
                            onDragLeave={(e) => handleFolderDragLeave(e, folder.id)}
                            onDrop={(e) => handleFolderDrop(e, folder.id)}
                            style={{
                                borderRadius: '8px',
                                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                                background: isDropTarget ? 'rgba(16, 185, 129, 0.06)' : 'transparent',
                                border: isDropTarget ? '1px dashed rgba(16, 185, 129, 0.5)' : '1px solid transparent',
                                padding: isDropTarget ? '4px' : '0px',
                                animation: isDropTarget ? 'dropPulse 1.5s ease-in-out infinite' : 'none'
                            }}
                        >
                            <div 
                                onMouseEnter={() => setHoverFolder(folder.id)}
                                onMouseLeave={() => setHoverFolder(null)}
                                onClick={() => toggleFolder(folder.id)}
                                style={{ 
                                    fontSize: '11px', textTransform: 'uppercase', color: isDropTarget ? 'var(--accent-primary)' : 'var(--text-muted)', fontWeight: 600, 
                                    marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                    cursor: 'pointer', padding: '4px 6px', borderRadius: '4px',
                                    background: hoverFolder === folder.id ? 'var(--bg-tertiary)' : 'transparent',
                                    transition: 'all 0.15s ease',
                                    pointerEvents: draggingChatId ? 'none' : 'auto'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    {openFolders[folder.id] ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                    <Folder size={12} color={isDropTarget ? 'var(--accent-primary)' : undefined} /> 
                                    <span>{folder.name}</span>
                                    {isDropTarget && <span style={{ fontSize: '10px', color: 'var(--accent-primary)', marginLeft: '4px', fontWeight: 500, fontStyle: 'italic', textTransform: 'none' }}>Drop here</span>}
                                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 400, marginLeft: '4px' }}>({folderChats.length})</span>
                                </div>
                                
                                {hoverFolder === folder.id && folder.id !== 'default' && !draggingChatId && (
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        <button onClick={(e) => handleEditFolder(e, folder)} style={{ color: 'var(--text-muted)' }}><Edit2 size={12}/></button>
                                        <button onClick={(e) => handleDeleteFolder(e, folder)} style={{ color: 'var(--danger)' }}><Trash2 size={12}/></button>
                                    </div>
                                )}
                            </div>
                            
                            {openFolders[folder.id] && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingLeft: '12px', minHeight: isDropTarget ? '32px' : 'auto' }}>
                                    {folderChats.length === 0 && isDropTarget && (
                                        <div style={{ padding: '12px', textAlign: 'center', fontSize: '11px', color: 'var(--accent-primary)', border: '1px dashed rgba(16,185,129,0.3)', borderRadius: '6px', background: 'rgba(16,185,129,0.04)', pointerEvents: 'none' }}>
                                            Drop chat here
                                        </div>
                                    )}
                                    {folderChats.length === 0 && !isDropTarget && (
                                        <div style={{ padding: '8px', textAlign: 'center', fontSize: '11px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                            No chats — drag one here
                                        </div>
                                    )}
                                    {folderChats.map(chat => (
                                        <div 
                                            key={chat.id}
                                            draggable="true"
                                            onDragStart={(e) => handleDragStart(e, chat.id)}
                                            onDragEnd={handleDragEnd}
                                            onMouseEnter={() => setHoverChat(chat.id)}
                                            onMouseLeave={() => setHoverChat(null)}
                                            style={{ 
                                                position: 'relative', 
                                                cursor: draggingChatId === chat.id ? 'grabbing' : 'grab', 
                                                userSelect: 'none',
                                                opacity: draggingChatId === chat.id ? 0.4 : 1,
                                                transform: draggingChatId === chat.id ? 'scale(0.97)' : 'scale(1)',
                                                transition: 'opacity 0.2s ease, transform 0.2s ease',
                                                pointerEvents: (draggingChatId && draggingChatId !== chat.id) ? 'none' : 'auto'
                                            }}
                                        >
                                            <div
                                                onClick={() => onSelectChat(chat.id)}
                                                style={{
                                                    width: '100%',
                                                    textAlign: 'left', padding: '8px', borderRadius: 'var(--radius-sm)',
                                                    background: currentChatId === chat.id ? 'var(--bg-tertiary)' : 'transparent',
                                                    color: currentChatId === chat.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                                                    fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px',
                                                    border: '1px solid', borderColor: currentChatId === chat.id ? 'var(--border-color)' : 'transparent',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s ease'
                                                }}
                                            >
                                                <GripVertical size={12} style={{ opacity: hoverChat === chat.id ? 0.6 : 0, transition: 'opacity 0.15s', flexShrink: 0, color: 'var(--text-muted)' }} />
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden', width: '100%' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <MessageSquare size={14} />
                                                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingRight: hoverChat === chat.id ? '40px' : '0' }}>{chat.title}</span>
                                                    </div>
                                                    {chat.createdAt && (
                                                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', paddingLeft: '22px', display: 'flex', gap: '6px' }}>
                                                            <span>{new Date(chat.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                                                            <span>•</span>
                                                            <span>{chat.fileCount || 0} files</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            
                                            {hoverChat === chat.id && !draggingChatId && (
                                                <div style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', display: 'flex', gap: '4px', background: currentChatId === chat.id ? 'var(--bg-tertiary)' : 'var(--bg-primary)', paddingLeft: '4px' }}>
                                                    <button onClick={(e) => handleEditChat(e, chat)} style={{ color: 'var(--text-muted)' }}><Edit2 size={12}/></button>
                                                    <button onClick={(e) => handleDeleteChat(e, chat)} style={{ color: 'var(--danger)' }}><Trash2 size={12}/></button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default ChatHistory;
