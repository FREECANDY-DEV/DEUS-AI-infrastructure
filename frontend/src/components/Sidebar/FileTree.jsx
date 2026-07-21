import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronRight, ChevronDown, File, Folder, Trash2, FileText, GripVertical } from 'lucide-react';

const openFolderPaths = new Set();
const cachedRootFiles = {};

const normPath = (p) => String(p || '').replace(/\\/g, '/').replace(/\/+/g, '/');

/** Ancestor folder paths for a file/folder path (workspace-relative). */
function ancestorFolderPaths(filePath) {
  const parts = normPath(filePath).split('/').filter(Boolean);
  if (parts.length <= 1) return [];
  const dirs = [];
  for (let i = 0; i < parts.length - 1; i++) {
    dirs.push(parts.slice(0, i + 1).join('/'));
  }
  return dirs;
}

function isAncestorOf(folderPath, filePath) {
  const folder = normPath(folderPath).toLowerCase();
  const file = normPath(filePath).toLowerCase();
  if (!folder || !file || folder === '.' ) return !!file;
  return file === folder || file.startsWith(folder + '/');
}

const TreeNode = ({ item, onOpenFile, fetchFiles, currentChatId }) => {
  const [isOpen, setIsOpen] = useState(openFolderPaths.has(item.path));
  const [children, setChildren] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);
  const itemPathRef = useRef(item.path);
  itemPathRef.current = item.path;

  const loadChildren = useCallback(async () => {
      setLoading(true);
      try {
        const res = await fetch(`http://localhost:3001/api/files/list?path=${encodeURIComponent(item.path)}`, {
            headers: { 'x-chat-id': currentChatId || '' }
        });
        const data = await res.json();
        setChildren(Array.isArray(data) ? data : []);
      } catch(e) { console.error(e); }
      setLoading(false);
  }, [item.path, currentChatId]);

  const openFolder = useCallback((andLoad = true) => {
    if (!item.isDirectory) return;
    openFolderPaths.add(item.path);
    setIsOpen(true);
    if (andLoad) loadChildren();
  }, [item.isDirectory, item.path, loadChildren]);

  const toggleOpen = () => {
    if (!item.isDirectory) {
      onOpenFile(item);
      return;
    }
    const nextState = !isOpen;
    if (nextState) {
      openFolder(true);
    } else {
      openFolderPaths.delete(item.path);
      setIsOpen(false);
    }
  };

  // Auto-expand + refresh when AI creates/edits under this folder
  useEffect(() => {
      let refreshTimer = null;
      const revealPath = (rawPath) => {
          if (!item.isDirectory || !rawPath) return false;
          if (!isAncestorOf(item.path, rawPath) && normPath(item.path) !== '.') return false;
          // Don't treat self-file as folder expand
          if (normPath(rawPath).toLowerCase() === normPath(item.path).toLowerCase() && !item.isDirectory) return false;
          openFolderPaths.add(item.path);
          setIsOpen(true);
          clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => loadChildren(), 80);
          return true;
      };

      const onPending = (e) => {
          const p = e?.detail?.path;
          if (p) {
              revealPath(p);
              return;
          }
          if (isOpen) {
              clearTimeout(refreshTimer);
              refreshTimer = setTimeout(() => loadChildren(), 150);
          }
      };

      const onWorkspace = (e) => {
          const p = e?.detail?.path;
          if (p) revealPath(p);
          else if (isOpen) {
              clearTimeout(refreshTimer);
              refreshTimer = setTimeout(() => loadChildren(), 150);
          }
      };

      const onExpand = (e) => {
          const paths = e?.detail?.paths || [];
          const me = normPath(item.path).toLowerCase();
          if (!item.isDirectory) return;
          if (paths.some((p) => normPath(p).toLowerCase() === me)) {
              openFolder(true);
          }
      };

      window.addEventListener('workspace-changed', onWorkspace);
      window.addEventListener('pending-files-changed', onPending);
      window.addEventListener('file-tree-expand', onExpand);
      return () => {
          clearTimeout(refreshTimer);
          window.removeEventListener('workspace-changed', onWorkspace);
          window.removeEventListener('pending-files-changed', onPending);
          window.removeEventListener('file-tree-expand', onExpand);
      };
  }, [isOpen, item.isDirectory, item.path, loadChildren, openFolder]);

  // If this folder was marked open globally (e.g. before mount), open + load
  useEffect(() => {
      if (item.isDirectory && openFolderPaths.has(item.path) && !isOpen) {
          setIsOpen(true);
          loadChildren();
      }
  }, [item.path, item.isDirectory]); // eslint-disable-line react-hooks/exhaustive-deps
  
  const handleCreate = async (e, type) => {
      e.stopPropagation();
      const name = prompt(`Enter ${type} name:`);
      if (!name) return;
      const targetPath = item.path === '.' ? name : `${item.path}/${name}`;
      
      try {
          if (type === 'folder') {
              await fetch('http://localhost:3001/api/files/create-folder', { method: 'POST', headers: {'Content-Type':'application/json', 'x-chat-id': currentChatId || ''}, body: JSON.stringify({path: targetPath})});
          } else {
              await fetch('http://localhost:3001/api/files/write', { method: 'POST', headers: {'Content-Type':'application/json', 'x-chat-id': currentChatId || ''}, body: JSON.stringify({path: targetPath, content: ''})});
          }
          if (isOpen) loadChildren();
          else if (item.path === '.') fetchFiles();
      } catch(err) { console.error(err); }
  };
  
  const handleDelete = async (e) => {
      e.stopPropagation();
      if (!window.confirm(`Are you sure you want to permanently delete the ${item.isDirectory ? 'folder' : 'file'} "${item.name}"? This action cannot be undone.`)) return;
      try {
          await fetch('http://localhost:3001/api/files/delete', { method: 'POST', headers: {'Content-Type':'application/json', 'x-chat-id': currentChatId || ''}, body: JSON.stringify({path: item.path})});
          window.dispatchEvent(new CustomEvent('discard-preview-file', {
              detail: { path: item.path, isDirectory: item.isDirectory }
          }));
          fetchFiles();
      } catch(err) { console.error(err); }
  };

  const handleDragStart = (e) => {
      if (item.pending && !item.isDirectory) {
          e.preventDefault();
          return;
      }
      e.stopPropagation();
      setIsDragging(true);
      e.dataTransfer.setData('text/plain', item.path);
      e.dataTransfer.effectAllowed = 'move';
      
      const ghost = document.createElement('div');
      ghost.textContent = item.name;
      ghost.style.cssText = `position: fixed; top: -1000px; left: -1000px; padding: 6px 12px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.4); border-radius: 6px; color: #10b981; font-size: 12px; font-weight: 600; backdrop-filter: blur(8px); box-shadow: 0 8px 24px rgba(0,0,0,0.4); pointer-events: none; white-space: nowrap; display: flex; align-items: center; gap: 6px; z-index: 99999;`;
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 0, 0);
      setTimeout(() => document.body.removeChild(ghost), 0);
  };

  const handleDragEnd = () => {
      setIsDragging(false);
  };

  const handleDragOver = (e) => {
      if (item.isDirectory) {
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
      }
  };

  const handleDragEnter = (e) => {
      if (item.isDirectory) {
          e.preventDefault();
          e.stopPropagation();
          dragCounterRef.current++;
          setIsDragOver(true);
          if (!isOpen) {
              setTimeout(() => {
                  if (dragCounterRef.current > 0) {
                      openFolder(true);
                  }
              }, 600);
          }
      }
  };

  const handleDragLeave = (e) => {
      e.stopPropagation();
      dragCounterRef.current--;
      if (dragCounterRef.current <= 0) {
          dragCounterRef.current = 0;
          setIsDragOver(false);
      }
  };

  const handleDrop = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      dragCounterRef.current = 0;
      if (!item.isDirectory) return;
      
      const sourcePath = e.dataTransfer.getData('text/plain');
      if (!sourcePath || sourcePath === item.path) return;
      if (item.path.startsWith(sourcePath + '/')) return;
      
      const fileName = sourcePath.split('/').pop();
      const destPath = item.path === '.' ? fileName : `${item.path}/${fileName}`;
      if (sourcePath === destPath) return;
      
      try {
          await fetch('http://localhost:3001/api/files/move', { 
              method: 'POST', 
              headers: {'Content-Type':'application/json', 'x-chat-id': currentChatId || ''}, 
              body: JSON.stringify({ sourcePath, destPath })
          });
          if (isOpen) loadChildren();
          fetchFiles();
          window.dispatchEvent(new CustomEvent('workspace-changed'));
      } catch(err) { console.error(err); }
  };

  const isDelete = item.pending && item.pendingKind === 'delete';
  const isCreate = item.pending && !isDelete && (item.pendingKind === 'create' || item.existed === false);
  const isEdit = item.pending && !isDelete && (item.pendingKind === 'edit' || (item.existed === true && item.pendingKind !== 'create'));
  const accent = isCreate ? '#4ade80' : (isEdit || isDelete) ? '#f87171' : undefined;

  return (
    <div style={{ position: 'relative' }}>
      <div 
        onClick={toggleOpen}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        draggable={item.name !== 'Root'}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{ 
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 6px', 
          cursor: isDragging ? 'grabbing' : 'pointer', borderRadius: '4px', color: 'var(--text-secondary)',
          background: isDragOver ? 'rgba(16, 185, 129, 0.12)' : (isHovered ? 'var(--bg-tertiary)' : 'transparent'),
          border: isDragOver ? '1px dashed rgba(16, 185, 129, 0.5)' : '1px solid transparent',
          userSelect: 'none',
          position: 'relative',
          opacity: isDragging ? 0.4 : 1,
          transform: isDragging ? 'scale(0.97)' : 'scale(1)',
          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
          boxShadow: isDragOver ? '0 0 12px rgba(16, 185, 129, 0.1)' : 'none'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
            {item.name !== 'Root' && (
                <GripVertical size={12} style={{ opacity: isHovered ? 0.5 : 0, transition: 'opacity 0.15s', flexShrink: 0, color: 'var(--text-muted)', cursor: 'grab' }} />
            )}
            {item.isDirectory && (
              <button
                onClick={(e) => { e.stopPropagation(); toggleOpen(); }}
                title={isOpen ? 'Collapse' : 'Expand'}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  margin: 0,
                  cursor: 'pointer',
                  opacity: 1,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {isOpen ? <ChevronDown size={14} style={{ transition: 'transform 0.15s' }} /> : <ChevronRight size={14} style={{ transition: 'transform 0.15s' }} />}
              </button>
            )}
            {item.isDirectory
              ? <Folder size={14} color={accent || 'var(--accent-primary)'} />
              : <File size={14} color={accent || 'var(--text-muted)'} />}
            <span
              style={{
                fontSize: '13px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                color: accent,
                fontWeight: accent ? 650 : undefined,
                textDecoration: isDelete ? 'line-through' : undefined,
              }}
              title={
                isDelete
                  ? (item.isDirectory ? 'Folder will be deleted — pending approval' : 'Will be deleted — pending approval')
                  : isCreate
                    ? (item.isDirectory ? 'New folder — contains pending creates' : 'New file — pending approval')
                    : isEdit
                      ? (item.isDirectory ? 'Folder has pending edits' : 'Modified — pending approval')
                      : item.name
              }
            >
              {item.name}
            </span>
            {isCreate && (
              <span style={{ fontSize: 9, fontWeight: 700, color: '#4ade80', flexShrink: 0 }}>new</span>
            )}
            {isEdit && (
              <span style={{ fontSize: 9, fontWeight: 700, color: '#f87171', flexShrink: 0 }}>edit</span>
            )}
            {isDelete && (
              <span style={{ fontSize: 9, fontWeight: 700, color: '#f87171', flexShrink: 0 }}>del</span>
            )}
            {isDragOver && <span style={{ fontSize: '10px', color: 'var(--accent-primary)', marginLeft: '4px', fontStyle: 'italic' }}>Drop here</span>}
        </div>
        
        {isHovered && item.name !== 'Root' && !isDragging && !(item.pending && !item.isDirectory) && (
            <div style={{ display: 'flex', gap: '4px' }}>
                {item.isDirectory && <button onClick={(e) => handleCreate(e, 'file')} title="New File" style={{padding: '2px', color: 'var(--text-muted)'}}><FileText size={12}/></button>}
                {item.isDirectory && <button onClick={(e) => handleCreate(e, 'folder')} title="New Folder" style={{padding: '2px', color: 'var(--text-muted)'}}><Folder size={12}/></button>}
                <button onClick={handleDelete} title="Delete" style={{padding: '2px', color: 'var(--danger)'}}><Trash2 size={12}/></button>
            </div>
        )}
      </div>
      
      {isOpen && item.isDirectory && (
        <div style={{ paddingLeft: '14px', borderLeft: '1px dotted var(--text-muted)', marginLeft: '13px', marginTop: '2px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {loading ? <div style={{padding: '4px 8px', fontSize: '12px', color: 'var(--text-muted)'}}>Loading...</div> : null}
          {children.map(child => (
            <TreeNode key={child.path} item={child} onOpenFile={onOpenFile} fetchFiles={loadChildren} currentChatId={currentChatId} />
          ))}
          {isDragOver && children.length === 0 && !loading && (
            <div style={{ padding: '8px', textAlign: 'center', fontSize: '11px', color: 'var(--accent-primary)', border: '1px dashed rgba(16,185,129,0.3)', borderRadius: '4px', background: 'rgba(16,185,129,0.04)' }}>
              Drop file here
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const FileTree = ({ onOpenFile, currentChatId }) => {
  const [items, setItems] = useState(cachedRootFiles[currentChatId || ''] || []);

  const fetchRootFiles = async () => {
    try {
      delete cachedRootFiles[currentChatId || ''];
      const res = await fetch('http://localhost:3001/api/files/list', {
          headers: { 'x-chat-id': currentChatId || '' }
      });
      const data = await res.json();
      const newItems = Array.isArray(data) ? data : [];
      cachedRootFiles[currentChatId || ''] = newItems;
      setItems(newItems);
    } catch(err) { console.error(err); setItems([]); }
  };

  const expandToPath = useCallback((filePath) => {
      if (!filePath) return;
      const dirs = ancestorFolderPaths(filePath);
      dirs.forEach((d) => openFolderPaths.add(d));
      window.dispatchEvent(new CustomEvent('file-tree-expand', {
          detail: { paths: dirs, reveal: filePath },
      }));
  }, []);

  useEffect(() => {
    if (cachedRootFiles[currentChatId || '']) {
        setItems(cachedRootFiles[currentChatId || '']);
    } else {
        setItems([]);
    }
    fetchRootFiles();

    let refreshTimer = null;
    const scheduleRefresh = (e) => {
      const p = e?.detail?.path;
      if (p) expandToPath(p);
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => fetchRootFiles(), 120);
    };
    window.addEventListener('workspace-changed', scheduleRefresh);
    window.addEventListener('pending-files-changed', scheduleRefresh);
    return () => {
        clearTimeout(refreshTimer);
        window.removeEventListener('workspace-changed', scheduleRefresh);
        window.removeEventListener('pending-files-changed', scheduleRefresh);
    };
  }, [currentChatId, expandToPath]);
  
  const handleCreateRoot = async (type) => {
      const name = prompt(`Enter ${type} name:`);
      if (!name) return;
      try {
          if (type === 'folder') {
              await fetch('http://localhost:3001/api/files/create-folder', { method: 'POST', headers: {'Content-Type':'application/json', 'x-chat-id': currentChatId || ''}, body: JSON.stringify({path: name})});
          } else {
              await fetch('http://localhost:3001/api/files/write', { method: 'POST', headers: {'Content-Type':'application/json', 'x-chat-id': currentChatId || ''}, body: JSON.stringify({path: name, content: ''})});
          }
          fetchRootFiles();
      } catch(err) { console.error(err); }
  };

  const handleRootDragOver = (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
  };

  const handleRootDrop = async (e) => {
      e.preventDefault();
      const sourcePath = e.dataTransfer.getData('text/plain');
      if (!sourcePath) return;
      
      const fileName = sourcePath.split('/').pop();
      if (sourcePath !== fileName) {
          try {
              await fetch('http://localhost:3001/api/files/move', {
                  method: 'POST',
                  headers: {'Content-Type':'application/json', 'x-chat-id': currentChatId || ''},
                  body: JSON.stringify({ sourcePath, destPath: fileName })
              });
              fetchRootFiles();
              window.dispatchEvent(new CustomEvent('workspace-changed'));
          } catch(err) { console.error(err); }
      }
  };

  if (!currentChatId) {
    return (
      <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <Folder size={32} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
        <div style={{ fontSize: '14px', fontWeight: 500, marginBottom: '6px' }}>No Chat Selected</div>
        <div style={{ fontSize: '12px', lineHeight: '1.4' }}>Select a conversation from the History tab to view and edit its workspace files.</div>
      </div>
    );
  }

  return (
    <div
        onDragOver={handleRootDragOver}
        onDrop={handleRootDrop}
    >
      <div style={{ display: 'flex', justifyContent: 'flex-start', gap: '8px', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)', marginBottom: '8px' }}>
         <button onClick={() => handleCreateRoot('file')} title="New File" style={{ color: 'var(--text-secondary)', padding: '4px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}><FileText size={14}/></button>
         <button onClick={() => handleCreateRoot('folder')} title="New Folder" style={{ color: 'var(--text-secondary)', padding: '4px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}><Folder size={14}/></button>
      </div>
      {items.map(item => (
        <TreeNode key={item.path} item={item} onOpenFile={onOpenFile} fetchFiles={fetchRootFiles} currentChatId={currentChatId} />
      ))}
    </div>
  );
};

export default FileTree;
