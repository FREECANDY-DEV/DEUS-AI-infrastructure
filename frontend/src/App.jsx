import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar/Sidebar';
import CodeEditor from './components/Editor/CodeEditor';
import ProjectPreview from './components/Editor/ProjectPreview';
import ChatPanel from './components/Agent/ChatPanel';
import TerminalPanel from './components/Terminal/TerminalPanel';
import SettingsModal from './components/SettingsModal';
import SystemStats from './components/SystemStats';
import FloatingEye from './components/FloatingEye';
import { MessageSquare, Terminal, Settings, ChevronDown, Home, Eye, Maximize2, Minimize2 } from 'lucide-react';
import { createManagedSocket } from './utils/managedSocket';
import './index.css';

const normalizeWorkspacePath = (pathStr, workspacePath) => {
  if (!pathStr) return '';
  let normalized = pathStr.replace(/\\/g, '/');
  if (workspacePath) {
    let rootNormalized = workspacePath.replace(/\\/g, '/');
    if (!rootNormalized.endsWith('/')) rootNormalized += '/';
    if (normalized.startsWith(rootNormalized)) {
      normalized = normalized.substring(rootNormalized.length);
    }
  }
  if (normalized.startsWith('/')) normalized = normalized.substring(1);
  return normalized;
};

const isPathAffectedByDeletion = (filePath, deletedPath, isDirectory) => {
  if (!filePath || !deletedPath) return false;
  const normF = String(filePath).replace(/\\/g, '/').toLowerCase();
  const normD = String(deletedPath).replace(/\\/g, '/').toLowerCase();
  const baseF = normF.split('/').pop();
  const baseD = normD.split('/').pop();
  if (!isDirectory) return normF === normD || baseF === baseD;
  if (!normD || normD === '.') return true;
  return normF === normD || normF.startsWith(`${normD}/`);
};

function App() {
  const [activeFile, setActiveFile] = useState(null);
  const [openFiles, setOpenFiles] = useState([]);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isTerminalExpanded, setIsTerminalExpanded] = useState(false);
  const [isTerminalMinimized, setIsTerminalMinimized] = useState(false); // Hidden but still running in background
  /** When true, middle pane shows live website preview instead of the code editor */
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  /** When true, the Agent panel widens to a large fixed fraction of the screen */
  const [isChatExpanded, setIsChatExpanded] = useState(false);

  // On a small screen, start with the side drawers collapsed so the editor is usable.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setIsSidebarOpen(false);
      setIsChatOpen(false);
    }
  }, []);

  useEffect(() => {
      // Only open when the user (or an explicit UI action with userInitiated) asks
      const handleOpenTerminal = (e) => {
          setIsTerminalOpen(true);
          if (e?.detail?.expand) setIsTerminalExpanded(true);
      };
      const handleOpenSettings = (e) => {
          setSettingsSection(e?.detail?.section || null);
          setIsSettingsOpen(true);
      };
      window.addEventListener('open-terminal', handleOpenTerminal);
      window.addEventListener('open-settings', handleOpenSettings);
      return () => {
          window.removeEventListener('open-terminal', handleOpenTerminal);
          window.removeEventListener('open-settings', handleOpenSettings);
      };
  }, []);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [showTerminalMenu, setShowTerminalMenu] = useState(false);
  
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const [chatWidth, setChatWidth] = useState(450);
  
  const [workspacePath, setWorkspacePath] = useState('');
  const [currentChatId, setCurrentChatId] = useState(() => {
      try { 
          const saved = localStorage.getItem('deus_current_chat_id');
          if (!saved) return null;
          return isNaN(Number(saved)) ? saved : Number(saved);
      }
      catch { return null; }
  });

  useEffect(() => {
      try {
          if (currentChatId) localStorage.setItem('deus_current_chat_id', currentChatId);
          else localStorage.removeItem('deus_current_chat_id');
      } catch {}
  }, [currentChatId]);

  const startResizeSidebar = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    let newWidth = startWidth;
    const onMouseMove = (moveEvent) => {
        newWidth = Math.max(200, Math.min(1200, startWidth + (moveEvent.clientX - startX)));
        const appContainer = document.getElementById('app-container');
        if (appContainer) {
            appContainer.style.setProperty('--sidebar-width', `${newWidth}px`);
        }
    };
    const onMouseUp = () => {
        setSidebarWidth(newWidth);
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  const startResizeChat = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = chatWidth;
    let newWidth = startWidth;
    const onMouseMove = (moveEvent) => {
        newWidth = Math.max(300, Math.min(1200, startWidth - (moveEvent.clientX - startX)));
        const appContainer = document.getElementById('app-container');
        if (appContainer) {
            appContainer.style.setProperty('--chat-width', `${newWidth}px`);
        }
    };
    const onMouseUp = () => {
        setChatWidth(newWidth);
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  useEffect(() => {
      const params = new URLSearchParams();
      if (currentChatId) params.set('chatId', currentChatId);
      const qs = params.toString() ? `?${params.toString()}` : '';
      fetch(`http://localhost:3001/api/workspace${qs}`)
        .then(res => res.json())
        .then(data => {
            setWorkspacePath(data.workspaceRoot || '');
            window.dispatchEvent(new CustomEvent('workspace-changed', {
                detail: { event: 'root-changed', path: data.workspaceRoot }
            }));
        })
        .catch(console.error);
  }, [currentChatId]);

  useEffect(() => {
      const ws = createManagedSocket('ws://localhost:3001/api/fs-events');
      ws.onmessage = (event) => {
          try {
              const data = JSON.parse(event.data);
              if (data.type === 'fs-event') {
                  window.dispatchEvent(new CustomEvent('workspace-changed', { detail: data }));
                  if (data.path && (data.path.includes('chat.json') || data.path.includes('projects') || data.path.includes('folders.json'))) {
                      window.dispatchEvent(new CustomEvent('chat-history-changed', { detail: data }));
                  }
              }
          } catch(e) {}
      };
      return () => ws.close();
  }, []);

  const rejectedPathsRef = React.useRef(new Set());

  const openFileInEditor = (rawPath, meta = {}) => {
    const path = normalizeWorkspacePath(rawPath, workspacePath);
    if (!path) return;
    const name = path.split(/[/\\]/).pop();

    const rawLower = String(rawPath).toLowerCase();
    const pathLower = String(path).toLowerCase();
    const baseLower = String(name).toLowerCase();

    // If user explicitly clicks file in File Tree, unlock it
    if (meta.userInitiated) {
      rejectedPathsRef.current.delete(rawLower);
      rejectedPathsRef.current.delete(pathLower);
      rejectedPathsRef.current.delete(baseLower);
    } else if (rejectedPathsRef.current.has(rawLower) || rejectedPathsRef.current.has(pathLower) || rejectedPathsRef.current.has(baseLower)) {
      return; // REJECTED FILE LOCK: NEVER OPEN ANY TAB FOR A REJECTED FILE!
    }

    const file = {
      path,
      name,
      isFile: true,
      pending: !!meta.pending,
      pendingId: meta.pendingId || null,
      pendingKind: meta.existed ? 'edit' : (meta.pending ? 'create' : null),
    };
    setOpenFiles(prev => {
      const existing = prev.find(f => f.path === path);
      if (existing) {
        return prev.map(f => (f.path === path ? { ...f, ...file } : f));
      }
      // Cap auto-opened tabs under heavy agent load
      const next = [...prev, file];
      return next.length > 16 ? next.slice(-16) : next;
    });
    // focus:false = register tab only (avoids thrashing DiffEditor when many files arrive)
    const shouldFocus = meta.focus !== false;
    if (shouldFocus) {
      setActiveFile(prev => (prev?.path === path ? { ...prev, ...file } : file));
    }

    // Seed center editor with staged content (create may not exist on disk yet)
    if (meta.content != null) {
      const isNew = meta.pending && !meta.existed;
      window.dispatchEvent(new CustomEvent('preview-streaming-file-normalized', {
        detail: {
          path,
          content: meta.content,
          // Brand-new files: always diff against empty so the whole file is green
          originalContent: isNew ? '' : (meta.originalContent != null ? meta.originalContent : ''),
          pending: true,
          focus: shouldFocus,
          existed: !!meta.existed,
          isNewFile: isNew,
        },
      }));
    }
  };

  const handleOpenFile = (file) => {
    const path = normalizeWorkspacePath(file.path, workspacePath);
    if (!path) return;
    const normalized = {
      ...file,
      path,
      name: path.split(/[/\\]/).pop(),
      pending: !!file.pending,
      pendingId: file.pendingId || null,
    };
    setOpenFiles(prev => {
      const existing = prev.find(f => f.path === path);
      if (existing) return prev.map(f => (f.path === path ? { ...f, ...normalized } : f));
      return [...prev, normalized];
    });
    setActiveFile(prev => (prev?.path === path ? { ...prev, ...normalized } : normalized));

    if (file.pending || file.pendingId) {
      const isNew = file.pendingKind === 'create' || file.existed === false;
      // Load staged body via /api/files/read (returns pending content) or use provided
      if (file.content != null) {
        window.dispatchEvent(new CustomEvent('preview-streaming-file', {
          detail: {
            path,
            content: file.content,
            originalContent: isNew ? '' : (file.originalContent ?? ''),
            pending: true,
            existed: !isNew,
            isNewFile: isNew,
          },
        }));
      } else {
        fetch(`http://localhost:3001/api/files/read?path=${encodeURIComponent(path)}`, {
          headers: { 'x-chat-id': currentChatId || '' },
        })
          .then(r => r.json())
          .then((data) => {
            if (!data || data.error) return;
            const newFile = data.existed === false;
            window.dispatchEvent(new CustomEvent('preview-streaming-file', {
              detail: {
                path,
                content: data.content ?? '',
                originalContent: newFile ? '' : (data.originalContent ?? ''),
                pending: !!data.pending,
                existed: !!data.existed,
                isNewFile: newFile,
              },
            }));
          })
          .catch(() => {});
      }
    }
  };

  const handleCloseFile = (filePath) => {
    const newFiles = openFiles.filter(f => f.path !== filePath);
    setOpenFiles(newFiles);
    if (activeFile?.path === filePath) {
      setActiveFile(newFiles.length > 0 ? newFiles[newFiles.length - 1] : null);
    }
  };

  useEffect(() => {
    const handlePreviewStreaming = (e) => {
        const rawPath = e.detail?.path;
        if (!rawPath || e.detail?.rejected) return;

        const path = normalizeWorkspacePath(rawPath, workspacePath);
        if (!path) return;

        const baseName = path.split(/[/\\]/).pop().toLowerCase();
        if (rejectedPathsRef.current.has(rawPath.toLowerCase()) || rejectedPathsRef.current.has(path.toLowerCase()) || rejectedPathsRef.current.has(baseName)) {
            return; // File was explicitly rejected by user — do not re-open preview!
        }

        // Single path: openFileInEditor seeds Monaco once (avoids double DiffEditor sync under multi-file load)
        openFileInEditor(path, {
          pending: true,
          content: e.detail.content,
          originalContent: e.detail.originalContent,
          pendingId: e.detail.pendingId,
          focus: e.detail.focus !== false,
          existed: !!e.detail.existed,
        });
    };

    const handleOpenFileEvent = (e) => {
        if (!e.detail?.path) return;
        const rawPath = e.detail.path;
        const isUserClick = !!e.detail?.userInitiated;
        if (isUserClick) {
            const baseName = String(rawPath).split(/[/\\]/).pop().toLowerCase();
            rejectedPathsRef.current.delete(rawPath.toLowerCase());
            rejectedPathsRef.current.delete(baseName);
        }

        openFileInEditor(e.detail.path, {
          pending: !!e.detail.pending,
          content: e.detail.content,
          originalContent: e.detail.originalContent,
          pendingId: e.detail.pendingId,
          focus: e.detail.focus !== false,
          existed: !!e.detail.existed,
          userInitiated: isUserClick,
        });
    };

    const handleDiscardPreview = (e) => {
        const rawPath = e.detail?.path;
        const isDirectory = !!e.detail?.isDirectory;
        if (!rawPath && !isDirectory) return;
        const normPath = rawPath ? normalizeWorkspacePath(rawPath, workspacePath) : null;
        if (rawPath) {
            rejectedPathsRef.current.add(String(rawPath).toLowerCase());
            rejectedPathsRef.current.add(String(rawPath).split(/[/\\]/).pop().toLowerCase());
        }
        if (normPath) {
            rejectedPathsRef.current.add(String(normPath).toLowerCase());
        }

        setOpenFiles(prev => {
            const newFiles = prev.filter(f => 
                !isPathAffectedByDeletion(f.path, rawPath, isDirectory) && 
                !isPathAffectedByDeletion(f.path, normPath, isDirectory)
            );
            setActiveFile(cur => (
                cur && (isPathAffectedByDeletion(cur.path, rawPath, isDirectory) || isPathAffectedByDeletion(cur.path, normPath, isDirectory))
                    ? (newFiles.length > 0 ? newFiles[newFiles.length - 1] : null)
                    : cur
            ));
            return newFiles;
        });
    };

    const handleWorkspaceFsEvent = (e) => {
        const { event, path: rawPath } = e.detail || {};
        if (!rawPath || !event) return;
        if (event === 'unlink') {
            window.dispatchEvent(new CustomEvent('discard-preview-file', {
                detail: { path: normalizeWorkspacePath(rawPath, workspacePath) }
            }));
        } else if (event === 'unlinkDir') {
            window.dispatchEvent(new CustomEvent('discard-preview-file', {
                detail: { path: normalizeWorkspacePath(rawPath, workspacePath), isDirectory: true }
            }));
        }
    };

    const handleAcceptPreview = (e) => {
        const path = normalizeWorkspacePath(e.detail?.path, workspacePath);
        if (!path) return;
        window.dispatchEvent(new CustomEvent('accept-preview-file-normalized', { detail: { path } }));
    };

    const handleOpenPreviewUrl = (e) => {
        setIsPreviewMode(true);
    };

    window.addEventListener('preview-streaming-file', handlePreviewStreaming);
    window.addEventListener('open-file', handleOpenFileEvent);
    window.addEventListener('discard-preview-file', handleDiscardPreview);
    window.addEventListener('accept-preview-file', handleAcceptPreview);
    window.addEventListener('open-preview-url', handleOpenPreviewUrl);
    window.addEventListener('workspace-changed', handleWorkspaceFsEvent);
    return () => {
        window.removeEventListener('preview-streaming-file', handlePreviewStreaming);
        window.removeEventListener('open-file', handleOpenFileEvent);
        window.removeEventListener('discard-preview-file', handleDiscardPreview);
        window.removeEventListener('accept-preview-file', handleAcceptPreview);
        window.removeEventListener('open-preview-url', handleOpenPreviewUrl);
        window.removeEventListener('workspace-changed', handleWorkspaceFsEvent);
    };
  }, [workspacePath]);

  const handleWorkspaceChange = async () => {
     if (!currentChatId) {
         alert('Select or create a chat first, then open a project folder for that chat.');
         return;
     }
     const newPath = prompt("Enter full absolute path to the project folder the AI should edit:", workspacePath);
     if (newPath) {
         try {
             const res = await fetch('http://localhost:3001/api/workspace', {
                 method: 'POST',
                 headers: {
                     'Content-Type': 'application/json',
                     'x-chat-id': currentChatId
                 },
                 body: JSON.stringify({ path: newPath, chatId: currentChatId })
             });
             const data = await res.json();
             if (data.success) {
                 setWorkspacePath(data.workspaceRoot);
                 setOpenFiles([]);
                 setActiveFile(null);
                 window.dispatchEvent(new CustomEvent('workspace-changed', {
                     detail: { event: 'root-changed', path: data.workspaceRoot }
                 }));
             } else {
                 alert(data.error || 'Failed to change workspace');
             }
         } catch(e) {
             alert('Failed to change workspace: ' + e.message);
         }
     }
  };

  return (
    <div id="app-container" className="app-container" style={{ flexDirection: 'column', position: 'relative', '--sidebar-width': isSidebarOpen ? `${sidebarWidth}px` : '0px', '--chat-width': isChatExpanded ? '100%' : `${chatWidth}px` }}>
      {/* FloatingEye lives at root level so nothing clips it */}
      {!isSidebarOpen && <FloatingEye onClick={() => setIsSidebarOpen(true)} />}
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '6px 16px', borderBottom: '1px solid var(--border-color)', height: '48px', flexShrink: 0, width: '100%', zIndex: 100 }}>
             {/* Left: Home button */}
             <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                 <a
                   href="/"
                   title="Back to Home"
                   style={{
                     display: 'flex', alignItems: 'center', gap: '6px',
                     padding: '5px 11px', borderRadius: '20px',
                     border: '1px solid rgba(156, 163, 175, 0.35)',
                     background: 'linear-gradient(135deg, rgba(156, 163, 175, 0.12) 0%, rgba(107, 114, 128, 0.08) 100%)',
                     color: 'rgba(209, 213, 219, 0.85)',
                     fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em',
                     textDecoration: 'none', textTransform: 'uppercase',
                     boxShadow: '0 0 10px rgba(156, 163, 175, 0.15)',
                     transition: 'all 0.2s ease',
                   }}
                   onMouseOver={e => { e.currentTarget.style.borderColor='rgba(156, 163, 175, 0.7)'; e.currentTarget.style.boxShadow='0 0 18px rgba(156, 163, 175, 0.35)'; e.currentTarget.style.color='#f3f4f6'; }}
                   onMouseOut={e => { e.currentTarget.style.borderColor='rgba(156, 163, 175, 0.35)'; e.currentTarget.style.boxShadow='0 0 10px rgba(156, 163, 175, 0.15)'; e.currentTarget.style.color='rgba(209, 213, 219, 0.85)'; }}
                 >
                   <MessageSquare size={12} />
                   Chat
                 </a>
             </div>
             {/* Center: System Stats */}
             <div style={{ display: 'flex', flex: 1, justifyContent: 'center', minWidth: 0 }}>
                 <SystemStats />
             </div>
             <div className="ide-header-actions" style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                 <button
                    type="button"
                    onClick={() => setIsPreviewMode((v) => !v)}
                    title={isPreviewMode ? 'Back to code editor' : 'Preview project website'}
                    style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px',
                        background: isPreviewMode ? 'rgba(96, 165, 250, 0.15)' : 'transparent',
                        border: '1px solid',
                        borderColor: isPreviewMode ? 'rgba(96, 165, 250, 0.55)' : 'transparent',
                        borderRadius: 'var(--radius-sm)',
                        color: isPreviewMode ? '#60a5fa' : 'var(--text-secondary)',
                        cursor: 'pointer',
                    }}
                 >
                     <Eye size={16} />
                     <span className="btn-label" style={{ fontSize: '13px', fontWeight: 500 }}>Preview</span>
                 </button>

                 <div style={{ position: 'relative', display: 'flex' }}>
                     <button 
                        onClick={() => {
                            if (!isTerminalOpen) { setIsTerminalOpen(true); setIsTerminalMinimized(false); }
                            else if (isTerminalMinimized) { setIsTerminalMinimized(false); } // Restore from background
                            else { setIsTerminalOpen(false); }
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', background: isTerminalOpen ? 'var(--bg-tertiary)' : 'transparent', border: '1px solid', borderColor: isTerminalOpen ? 'var(--border-color)' : 'transparent', borderRadius: 'var(--radius-sm) 0 0 var(--radius-sm)', color: isTerminalOpen ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                     >
                         <Terminal size={16} />
                         <span className="btn-label" style={{ fontSize: '13px', fontWeight: 500 }}>Terminal</span>
                     </button>
                     <button 
                        onClick={() => setShowTerminalMenu(!showTerminalMenu)}
                        style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', background: isTerminalOpen ? 'var(--bg-tertiary)' : 'transparent', border: '1px solid', borderLeft: 'none', borderColor: isTerminalOpen ? 'var(--border-color)' : 'transparent', borderRadius: '0 var(--radius-sm) var(--radius-sm) 0', color: isTerminalOpen ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                     >
                         <ChevronDown size={14} />
                     </button>
                     {showTerminalMenu && (
                         <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: '4px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '4px', zIndex: 100, display: 'flex', flexDirection: 'column', minWidth: '120px', boxShadow: '0 4px 6px rgba(0,0,0,0.3)', overflow: 'hidden' }}>
                            {['powershell', 'cmd', 'wsl', 'bash'].map(s => (
                                <button key={s} onClick={() => {
                                    setIsTerminalOpen(true);
                                    window.dispatchEvent(new CustomEvent('open-terminal-shell', { detail: { shell: s } }));
                                    setShowTerminalMenu(false);
                                }} style={{ padding: '8px 12px', textAlign: 'left', fontSize: '11px', color: 'var(--text-secondary)', background: 'transparent', border: 'none', borderBottom: '1px solid var(--border-color)', cursor: 'pointer', textTransform: 'capitalize' }}>
                                    {s}
                                </button>
                            ))}
                         </div>
                     )}
                 </div>
                 
                 {isChatOpen && (
                     <button
                        type="button"
                        onClick={() => setIsChatExpanded(v => { if (!v) setIsSidebarOpen(false); return !v; })}
                        title={isChatExpanded ? 'Restore panel width' : 'Expand panel'}
                        className="mobile-hide"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', background: isChatExpanded ? 'var(--accent-glow)' : 'transparent', border: '1px solid', borderColor: isChatExpanded ? 'var(--accent-primary)' : 'var(--border-color)', borderRadius: 'var(--radius-sm)', color: isChatExpanded ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                     >
                         {isChatExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                     </button>
                 )}
                 <button
                    onClick={() => setIsChatOpen(!isChatOpen)}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', background: isChatOpen ? 'var(--accent-glow)' : 'transparent', border: '1px solid', borderColor: isChatOpen ? 'var(--accent-primary)' : 'var(--border-color)', borderRadius: 'var(--radius-sm)', color: isChatOpen ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                 >
                     <MessageSquare size={16} />
                     <span className="btn-label" style={{ fontSize: '13px', fontWeight: 500 }}>{isChatOpen ? 'Hide Agent' : 'Agent Chat'}</span>
                 </button>
             </div>
      </div>

      <div className="ide-body" style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>

          <div className="sidebar-container glass-panel" style={{ position: 'relative', display: isSidebarOpen ? 'block' : 'none' }}>
            <div onMouseDown={startResizeSidebar} style={{ position: 'absolute', right: -3, top: 0, bottom: 0, width: 6, cursor: 'col-resize', zIndex: 50 }} />
            <Sidebar 
                key={workspacePath}
                onOpenFile={handleOpenFile} 
                workspacePath={workspacePath} 
                onChangeWorkspace={handleWorkspaceChange}
                onSelectChat={(id) => {
                    setCurrentChatId(id);
                    setIsChatOpen(true);
                    if (window.innerWidth <= 768) {
                        setIsSidebarOpen(false);
                    }
                }}
                currentChatId={currentChatId}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onCloseSidebar={() => setIsSidebarOpen(false)}
            />
          </div>
          
          <div className="main-content" style={{ display: 'flex', flexDirection: 'row', flex: 1, overflow: 'hidden' }}>
            {/* Editor + Terminal (Middle Column) */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative', overflow: 'hidden' }}>
                <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
                    {isPreviewMode ? (
                      <ProjectPreview chatId={currentChatId} />
                    ) : (
                      <CodeEditor 
                        activeFile={activeFile} 
                        openFiles={openFiles}
                        onCloseFile={handleCloseFile}
                        onSelectFile={setActiveFile}
                        currentChatId={currentChatId}
                      />
                    )}
                </div>
                <div style={{
                    display: isTerminalOpen && !isTerminalMinimized ? 'block' : 'none',
                    height: isTerminalExpanded ? '60%' : '30%',
                    minHeight: isTerminalOpen && !isTerminalMinimized ? '200px' : '0',
                    transition: 'height 0.2s ease',
                    borderTop: isTerminalOpen && !isTerminalMinimized ? '1px solid var(--border-color)' : 'none'
                }}>
                    <TerminalPanel
                        onClose={() => { setIsTerminalOpen(false); setIsTerminalMinimized(false); }}
                        isExpanded={isTerminalExpanded}
                        onToggleExpand={() => setIsTerminalExpanded(!isTerminalExpanded)}
                        currentChatId={currentChatId}
                        onMinimize={() => setIsTerminalMinimized(true)}
                    />
                </div>
                {/* Minimized-terminal pill — terminal keeps running in background; click to restore */}
                {isTerminalOpen && isTerminalMinimized && (
                    <button
                        onClick={() => setIsTerminalMinimized(false)}
                        title="Terminal running in background — click to restore"
                        style={{
                            position: 'absolute', bottom: '14px', right: '14px', zIndex: 60,
                            display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 14px',
                            background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                            borderRadius: '20px', color: 'var(--text-primary)', cursor: 'pointer',
                            boxShadow: '0 4px 16px rgba(0,0,0,0.5)', fontSize: '12px', fontWeight: 600
                        }}
                    >
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 6px #22c55e', flexShrink: 0 }} />
                        <Terminal size={14} />
                        <span>Terminal</span>
                    </button>
                )}
            </div>

            {/* ChatPanel (Right Column) */}
            <div className={`chat-overlay ${isChatOpen ? 'open' : ''}`} style={{ position: 'relative', flexShrink: 0 }}>
                {!isChatExpanded && (
                    <div className="chat-resize-handle" onMouseDown={startResizeChat} style={{ position: 'absolute', left: -3, top: 0, bottom: 0, width: 6, cursor: 'col-resize', zIndex: 50 }} />
                )}
                <div className="chat-inner">
                    <ChatPanel chatId={currentChatId} onChatCreated={setCurrentChatId} onOpenFile={handleOpenFile} activeFile={activeFile} openFiles={openFiles} />
                </div>
            </div>
          </div>
      </div>
      
      {isSettingsOpen && <SettingsModal onClose={() => { setIsSettingsOpen(false); setSettingsSection(null); }} initialSection={settingsSection} />}
    </div>
  );
}

export default App;
