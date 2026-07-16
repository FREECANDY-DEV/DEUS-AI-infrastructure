import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { DiffEditor } from '@monaco-editor/react';
import { X, Save } from 'lucide-react';

const Typewriter = ({ text }) => {
  const [displayText, setDisplayText] = useState('');
  useEffect(() => {
    let timeout;
    let i = 0;
    let isDeleting = false;
    
    const tick = () => {
      setDisplayText(text.substring(0, i));
      let nextSpeed = isDeleting ? 20 : 60;
      if (!isDeleting && i === text.length) {
        nextSpeed = 3000;
        isDeleting = true;
      } else if (isDeleting && i === 0) {
        nextSpeed = 800;
        isDeleting = false;
      } else {
        i += isDeleting ? -1 : 1;
      }
      timeout = setTimeout(tick, nextSpeed);
    };
    
    timeout = setTimeout(tick, 100);
    return () => clearTimeout(timeout);
  }, [text]);
  
  return (
    <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '13px' }}>
      <span style={{ borderRight: '2px solid var(--text-muted)', paddingRight: '4px', animation: 'blink 1s step-end infinite' }}>
        {displayText}
      </span>
      <style>{`@keyframes blink { 50% { border-color: transparent; } }`}</style>
    </p>
  );
};

const MatrixPlaceholder = () => {
  const [variant, setVariant] = useState('[ DEUS ]');
  const [fontSize, setFontSize] = useState('16px');
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const variants = window.asciiVariants || ["[ DEUS ]"];
    let maxGlobalLineLen = 1;
    let maxGlobalLines = 1;
    variants.forEach(v => {
        const lines = v.split('\n');
        maxGlobalLines = Math.max(maxGlobalLines, lines.length);
        maxGlobalLineLen = Math.max(maxGlobalLineLen, ...lines.map(l => l.length));
    });

    const changeAscii = () => {
        const v = variants[Math.floor(Math.random() * variants.length)].trim();
        setVariant(v);
        
        const targetWidth = containerRef.current?.offsetWidth || 600; 
        const targetHeight = containerRef.current?.offsetHeight || 300;
        
        const fontSizeW = (targetWidth - maxGlobalLineLen * 2) / (maxGlobalLineLen * 0.6);
        const fontSizeH = targetHeight / (maxGlobalLines * 1.2);
        
        const newFontSize = Math.min(fontSizeW, fontSizeH);
        setFontSize(Math.max(10, Math.min(newFontSize, 24)) + 'px');
    };

    changeAscii();
    const intervalAscii = setInterval(changeAscii, 2500);
    window.addEventListener('resize', changeAscii);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const matrixFontSize = 14;
    let columns = 0;
    let drops = [];

    const resizeMatrix = () => {
      canvas.width = canvas.parentElement.offsetWidth;
      canvas.height = canvas.parentElement.offsetHeight;
      const newColumns = Math.floor(canvas.width / matrixFontSize);
      if (newColumns > columns) {
        const extra = Array(newColumns - columns).fill(1).map(() => Math.random() * -100);
        drops = [...drops, ...extra];
        columns = newColumns;
      }
    };
    resizeMatrix();
    window.addEventListener('resize', resizeMatrix);

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789{}[]<>/=;:';

    const draw = () => {
      ctx.fillStyle = 'rgba(10, 10, 15, 0.06)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = `${matrixFontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const char = chars[Math.floor(Math.random() * chars.length)];
        const x = i * matrixFontSize;
        const y = drops[i] * matrixFontSize;

        ctx.fillStyle = 'rgba(0, 255, 70, 0.12)';
        ctx.fillText(char, x, y);

        if (Math.random() > 0.96) {
          ctx.fillStyle = 'rgba(0, 255, 70, 0.25)';
          ctx.fillText(char, x, y);
        }

        if (y > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }
    };

    const intervalMatrix = setInterval(draw, 50);

    return () => {
      clearInterval(intervalAscii);
      clearInterval(intervalMatrix);
      window.removeEventListener('resize', changeAscii);
      window.removeEventListener('resize', resizeMatrix);
    };
  }, []);

  return (
    <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: 'var(--bg-primary)' }} ref={containerRef}>
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0.2 }}
      />
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        zIndex: 2, pointerEvents: 'none'
      }}>
        <div style={{ textAlign: 'center' }}>
          <style>{`
            @keyframes float {
              0% { transform: translateY(0px); }
              50% { transform: translateY(-10px); }
              100% { transform: translateY(0px); }
            }
          `}</style>
          <pre style={{ 
            fontSize: fontSize,
            fontWeight: 700, 
            marginBottom: '32px', 
            color: 'var(--accent-primary)', 
            textShadow: '0 0 20px rgba(0,255,70,0.3)',
            fontFamily: 'monospace, "Courier New", Courier',
            textAlign: 'left',
            lineHeight: '1.2',
            display: 'inline-block',
            animation: 'float 3s ease-in-out infinite',
            transition: 'opacity 0.5s ease',
            letterSpacing: '1px'
          }}>
{variant}
          </pre>
          <Typewriter text="Select a file from the explorer to begin editing." />
        </div>
      </div>
    </div>
  );
};

const detachDiffEditor = (diffEditor) => {
  if (!diffEditor) return;
  try {
    diffEditor.setModel(null);
  } catch {
    // DiffEditor may already be mid-dispose.
  }
};

const disposeFileModels = (monaco, filePath) => {
  if (!monaco || !filePath) return;
  const originalUri = monaco.Uri.parse(`${filePath}#original`);
  const modifiedUri = monaco.Uri.parse(`${filePath}#modified`);
  monaco.editor.getModel(originalUri)?.dispose();
  monaco.editor.getModel(modifiedUri)?.dispose();
};

const CodeEditor = ({ activeFile, openFiles, onCloseFile, onSelectFile, currentChatId }) => {
  const [fileStates, setFileStates] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const diffEditorRef = useRef(null);
  const monacoRef = useRef(null);
  const changeListenerRef = useRef(null);
  const activeFilePathRef = useRef(null);
  const suppressModelChangeRef = useRef(false);
  const fileStatesRef = useRef(fileStates);
  const previewRafRef = useRef(null);
  const pendingPreviewUpdatesRef = useRef(new Map());
  fileStatesRef.current = fileStates;

  const getActiveState = () => {
    if (!activeFile) return {};
    return fileStates[activeFile.path] || {
      content: '',
      originalContent: '',
      isDiffMode: false,
      isModified: false,
      isLargeFile: false,
      largeFileMessage: '',
      isPendingPreview: false
    };
  };

  const activeState = getActiveState();

  const updateFileState = (filePath, updates) => {
    setFileStates(prev => {
      const current = prev[filePath] || {
        content: '',
        originalContent: '',
        isDiffMode: false,
        isModified: false,
        isLargeFile: false,
        largeFileMessage: '',
        isPendingPreview: false
      };
      const hasChange = Object.entries(updates).some(([key, value]) => current[key] !== value);
      if (!hasChange) return prev;
      return {
        ...prev,
        [filePath]: {
          ...current,
          ...updates
        }
      };
    });
  };

  const fetchOriginalFromDisk = useCallback(async (path) => {
    try {
      const res = await fetch(`http://localhost:3001/api/files/read?path=${encodeURIComponent(path)}`, {
        headers: { 'x-chat-id': currentChatId || '' }
      });
      if (res.status === 404) {
        updateFileState(path, { originalContent: '', isPendingPreview: true });
        return;
      }
      const data = await res.json();
      if (!res.ok || data.error) {
        if (isMissingFileError(data.error)) {
          updateFileState(path, { originalContent: '', isPendingPreview: true });
        }
        return;
      }
      updateFileState(path, {
        originalContent: data.content || data.preview || '',
        isPendingPreview: false
      });
    } catch {
      // Ignore transient read failures during preview streaming.
    }
  }, [currentChatId]);

  const isMissingFileError = (msg) => typeof msg === 'string' && (msg.includes('ENOENT') || msg.includes('no such file'));

  const releaseModelChangeSuppression = useCallback(() => {
    requestAnimationFrame(() => {
      suppressModelChangeRef.current = false;
    });
  }, []);

  const applyStreamingContentToEditor = useCallback((path, streamContent) => {
    if (path !== activeFilePathRef.current || !diffEditorRef.current) return;
    const modified = diffEditorRef.current.getModifiedEditor?.();
    const model = modified?.getModel();
    if (!model || model.getValue() === streamContent) return;
    suppressModelChangeRef.current = true;
    model.setValue(streamContent);
    releaseModelChangeSuppression();
  }, [releaseModelChangeSuppression]);

  const schedulePreviewStateUpdate = useCallback((path, streamContent) => {
    pendingPreviewUpdatesRef.current.set(path, streamContent);
    if (previewRafRef.current !== null) return;
    previewRafRef.current = requestAnimationFrame(() => {
      previewRafRef.current = null;
      const updates = pendingPreviewUpdatesRef.current;
      pendingPreviewUpdatesRef.current = new Map();
      updates.forEach((content, updatePath) => {
        updateFileState(updatePath, {
          content,
          isDiffMode: true,
          isPendingPreview: true
        });
      });
    });
  }, []);

  const acceptPreviewForPath = useCallback(async (path) => {
    if (!path) return;

    if (path === activeFilePathRef.current) {
      suppressModelChangeRef.current = true;
    }

    try {
      const res = await fetch(`http://localhost:3001/api/files/read?path=${encodeURIComponent(path)}`, {
        headers: { 'x-chat-id': currentChatId || '' }
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        const existing = fileStatesRef.current[path];
        if (existing) {
          updateFileState(path, {
            isDiffMode: false,
            isPendingPreview: false,
            isModified: false,
            originalContent: existing.content
          });
        }
        if (path === activeFilePathRef.current) releaseModelChangeSuppression();
        return;
      }

      const fileContent = data.content || data.preview || '';
      updateFileState(path, {
        content: fileContent,
        originalContent: fileContent,
        isDiffMode: false,
        isModified: false,
        isPendingPreview: false,
        isLargeFile: !!data.truncated,
        largeFileMessage: data.message || (data.truncated ? `File preview truncated at ${Math.round((data.size || 0) / 1024)} KB.` : '')
      });
      if (path === activeFilePathRef.current) releaseModelChangeSuppression();
    } catch {
      const existing = fileStatesRef.current[path];
      if (existing) {
        updateFileState(path, {
          isDiffMode: false,
          isPendingPreview: false,
          isModified: false,
          originalContent: existing.content
        });
      }
      if (path === activeFilePathRef.current) releaseModelChangeSuppression();
    }
  }, [currentChatId, releaseModelChangeSuppression]);

  const loadFile = (force = false) => {
    if (activeFile) {
      const existing = fileStatesRef.current[activeFile.path];
      if (!force && existing && (existing.isPendingPreview || existing.isDiffMode || existing.originalContent !== '')) {
        return;
      }

      fetch(`http://localhost:3001/api/files/read?path=${encodeURIComponent(activeFile.path)}`, {
        headers: { 'x-chat-id': currentChatId || '' }
      })
        .then(async res => {
            const data = await res.json();
            if (!res.ok || data.error) {
                if (isMissingFileError(data.error)) {
                    updateFileState(activeFile.path, {
                        content: existing?.content || '',
                        originalContent: '',
                        isDiffMode: !!(existing?.content),
                        isPendingPreview: true,
                        isLargeFile: false,
                        largeFileMessage: '',
                        isModified: false
                    });
                    return;
                }
                console.error(data.error);
                updateFileState(activeFile.path, {
                    content: 'Unable to open file: ' + data.error,
                    isLargeFile: false,
                    largeFileMessage: '',
                    isModified: false,
                    isPendingPreview: false
                });
                return;
            }

            const fileContent = data.content || data.preview || '';
            updateFileState(activeFile.path, {
                content: fileContent,
                originalContent: fileContent,
                isDiffMode: false,
                isModified: false,
                isLargeFile: !!data.truncated,
                largeFileMessage: data.message || (data.truncated ? `File preview truncated at ${Math.round((data.size || 0) / 1024)} KB.` : ''),
                isPendingPreview: false
            });
        })
        .catch(err => console.error(err));
    }
  };

  useEffect(() => {
    loadFile();
  }, [activeFile?.path, currentChatId]);

  useEffect(() => {
    const handleWorkspaceChanged = (e) => {
        const detail = e.detail;
        if (detail && (detail.event === 'change' || detail.event === 'add') && activeFile) {
            const existing = fileStatesRef.current[activeFile.path];
            if (!existing?.isPendingPreview) {
              loadFile(true);
            }
        }
    };
    const handlePreviewStreaming = (e) => {
        const { path, content: streamContent } = e.detail;
        const existing = fileStatesRef.current[path] || {
            content: '',
            originalContent: '',
            isDiffMode: false,
            isModified: false,
            isLargeFile: false,
            largeFileMessage: '',
            isPendingPreview: false
        };

        if (existing.content === streamContent && existing.isDiffMode && existing.isPendingPreview) {
            return;
        }

        applyStreamingContentToEditor(path, streamContent);
        schedulePreviewStateUpdate(path, streamContent);

        if (existing.originalContent === undefined || existing.originalContent === '') {
            fetchOriginalFromDisk(path);
        }
    };

    const isPathAffectedByDeletion = (filePath, deletedPath, isDirectory) => {
        if (!isDirectory) return filePath === deletedPath;
        if (!deletedPath || deletedPath === '.') return true;
        return filePath === deletedPath || filePath.startsWith(`${deletedPath}/`);
    };

    const handleDiscardPreview = (e) => {
        const path = e.detail?.path;
        const isDirectory = !!e.detail?.isDirectory;
        if (!path && !isDirectory) return;

        const affectedPaths = Object.keys(fileStatesRef.current).filter((filePath) =>
          isPathAffectedByDeletion(filePath, path, isDirectory)
        );

        if (affectedPaths.includes(activeFilePathRef.current)) {
          detachDiffEditor(diffEditorRef.current);
          diffEditorRef.current = null;
        }

        setFileStates(prev => {
            const next = { ...prev };
            Object.keys(next).forEach((filePath) => {
                if (isPathAffectedByDeletion(filePath, path, isDirectory)) {
                    delete next[filePath];
                }
            });
            return next;
        });

        if (monacoRef.current) {
          requestAnimationFrame(() => {
            affectedPaths.forEach((filePath) => disposeFileModels(monacoRef.current, filePath));
          });
        }
    };

    const handleAcceptPreview = (e) => {
        const path = e.detail?.path;
        if (!path) return;
        acceptPreviewForPath(path);
    };

    window.addEventListener('workspace-changed', handleWorkspaceChanged);
    window.addEventListener('preview-streaming-file-normalized', handlePreviewStreaming);
    window.addEventListener('discard-preview-file', handleDiscardPreview);
    window.addEventListener('accept-preview-file-normalized', handleAcceptPreview);
    return () => {
        window.removeEventListener('workspace-changed', handleWorkspaceChanged);
        window.removeEventListener('preview-streaming-file-normalized', handlePreviewStreaming);
        window.removeEventListener('discard-preview-file', handleDiscardPreview);
        window.removeEventListener('accept-preview-file-normalized', handleAcceptPreview);
    };
  }, [activeFile?.path, currentChatId, fetchOriginalFromDisk, acceptPreviewForPath, applyStreamingContentToEditor, schedulePreviewStateUpdate]);

  useEffect(() => {
    const previousPath = activeFilePathRef.current;
    activeFilePathRef.current = activeFile?.path ?? null;

    return () => {
      if (!previousPath || !monacoRef.current) return;
      requestAnimationFrame(() => disposeFileModels(monacoRef.current, previousPath));
    };
  }, [activeFile?.path]);

  const handleEditorChange = useCallback((value) => {
    const path = activeFilePathRef.current;
    if (!path || suppressModelChangeRef.current) return;
    const state = fileStatesRef.current[path];
    if (state?.isLargeFile) return;
    if (value === (state?.content ?? '')) return;
    updateFileState(path, {
        content: value,
        isModified: true
    });
  }, []);

  useEffect(() => {
    return () => {
      if (previewRafRef.current !== null) {
        cancelAnimationFrame(previewRafRef.current);
        previewRafRef.current = null;
      }
      pendingPreviewUpdatesRef.current.clear();
    };
  }, [activeFile?.path]);

  const handleEditorDidMount = (editor, monaco) => {
    monacoRef.current = monaco;
    diffEditorRef.current = editor;

    changeListenerRef.current?.dispose();
    const modifiedEditor = editor.getModifiedEditor();
    changeListenerRef.current = modifiedEditor.onDidChangeModelContent(() => {
      handleEditorChange(modifiedEditor.getValue());
    });

    modifiedEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
        saveFileRef.current();
    });
  };

  useEffect(() => {
    if (!activeFile || !activeState.isDiffMode || !diffEditorRef.current) return;
    const modified = diffEditorRef.current.getModifiedEditor?.();
    if (modified) {
      const lineCount = modified.getModel()?.getLineCount() || 1;
      modified.revealLine(lineCount);
    }
  }, [activeFile?.path, activeState.content, activeState.isDiffMode]);

  useEffect(() => {
    return () => {
      changeListenerRef.current?.dispose();
      changeListenerRef.current = null;
      detachDiffEditor(diffEditorRef.current);
      diffEditorRef.current = null;
    };
  }, []);

  const saveFileRef = useRef(async () => {});

  const saveFile = async () => {
    if (!activeFile || activeState.isLargeFile || !diffEditorRef.current) return;
    setIsSaving(true);
    try {
      const value = diffEditorRef.current.getModifiedEditor().getValue();
      await fetch('http://localhost:3001/api/files/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-chat-id': currentChatId || '' },
        body: JSON.stringify({ path: activeFile.path, content: value })
      });
      updateFileState(activeFile.path, {
          isModified: false,
          originalContent: value
      });
    } catch(e) {
      console.error(e);
    }
    setIsSaving(false);
  };
  saveFileRef.current = saveFile;

  const getLanguage = (filename) => {
    if (!filename) return 'javascript';
    if (filename.endsWith('.js') || filename.endsWith('.jsx')) return 'javascript';
    if (filename.endsWith('.ts') || filename.endsWith('.tsx')) return 'typescript';
    if (filename.endsWith('.css')) return 'css';
    if (filename.endsWith('.html')) return 'html';
    if (filename.endsWith('.json')) return 'json';
    if (filename.endsWith('.md')) return 'markdown';
    return 'plaintext';
  };

  const exitDiffMode = (updates) => {
    if (!activeFile) return;
    suppressModelChangeRef.current = true;
    updateFileState(activeFile.path, updates);
    releaseModelChangeSuppression();
  };

  const editorOptions = useMemo(() => ({
    renderSideBySide: false,
    renderIndicators: activeState.isDiffMode,
    renderOverviewRuler: activeState.isDiffMode,
    diffWordWrap: 'on',
    ignoreTrimWhitespace: false,
    readOnly: false,
    originalEditable: false,
    minimap: { enabled: true },
    fontSize: 14,
    fontFamily: 'JetBrains Mono, monospace',
    wordWrap: 'on',
    padding: { top: 16 },
    scrollBeyondLastLine: false,
  }), [activeState.isDiffMode]);

  if (!activeFile) {
    return <MatrixPlaceholder />;
  }

  const diffOriginal = activeState.isDiffMode ? activeState.originalContent : activeState.content;
  const modelBasePath = activeFile.path;

  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ display: 'flex', background: 'var(--bg-secondary)', overflowX: 'auto', borderBottom: '1px solid var(--border-color)' }}>
        {openFiles.map(file => {
          const fileState = fileStates[file.path] || {};
          const isFileModified = fileState.isModified;
          return (
            <div 
              key={file.path}
              onClick={() => onSelectFile(file)}
              style={{
                padding: '8px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                background: activeFile.path === file.path ? 'var(--bg-primary)' : 'transparent',
                borderTop: activeFile.path === file.path ? '2px solid var(--accent-primary)' : '2px solid transparent',
                borderRight: '1px solid var(--border-color)',
                color: activeFile.path === file.path ? 'var(--text-primary)' : 'var(--text-secondary)'
              }}
            >
              <span style={{ fontSize: '14px', whiteSpace: 'nowrap' }}>
                {file.name} {isFileModified ? '•' : ''}
              </span>
              <button 
                onClick={(e) => { e.stopPropagation(); onCloseFile(file.path); }}
                style={{ display: 'flex', alignItems: 'center', opacity: 0.6, padding: '2px' }}
                onMouseEnter={(e) => e.currentTarget.style.opacity = 1}
                onMouseLeave={(e) => e.currentTarget.style.opacity = 0.6}
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', borderBottom: '1px solid var(--border-color)', minHeight: '36px' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {activeFile.path} {activeState.isModified ? '• (modified)' : ''}
          {activeState.isPendingPreview ? ' • preview' : ''}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {activeState.isDiffMode && (
            <>
              <button
                onClick={() => {
                  exitDiffMode({
                    isDiffMode: false,
                    originalContent: activeState.content,
                    isModified: true,
                    isPendingPreview: false
                  });
                }}
                style={{
                  padding: '2px 8px',
                  fontSize: '11px',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  borderRadius: '3px',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  fontWeight: 500
                }}
              >
                Accept
              </button>
              <button
                onClick={() => {
                  exitDiffMode({
                    isDiffMode: false,
                    content: activeState.originalContent,
                    isPendingPreview: false
                  });
                  window.dispatchEvent(new CustomEvent('discard-preview-file', { detail: { path: activeFile.path } }));
                }}
                style={{
                  padding: '2px 8px',
                  fontSize: '11px',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  borderRadius: '3px',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  fontWeight: 500
                }}
              >
                Discard
              </button>
            </>
          )}
          <button 
            onClick={saveFile}
            disabled={isSaving || !activeState.isModified || activeState.isLargeFile}
            style={{ 
              display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px',
              background: (!activeState.isLargeFile && activeState.isModified) ? 'var(--accent-primary)' : 'rgba(255,255,255,0.08)',
              color: (!activeState.isLargeFile && activeState.isModified) ? '#000' : 'var(--text-muted)',
              padding: '2px 8px', borderRadius: '3px', border: '1px solid var(--border-color)'
            }}
          >
            <Save size={12} /> {activeState.isLargeFile ? 'Disabled' : (isSaving ? 'Saving...' : 'Save')}
          </button>
        </div>
      </div>

      {activeState.isLargeFile && (
        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', height: '100%', boxSizing: 'border-box' }}>
          <div style={{ padding: '12px', borderRadius: 'var(--radius-md)', background: 'rgba(250, 204, 21, 0.12)', border: '1px solid rgba(250, 204, 21, 0.25)', color: 'var(--text-primary)', fontSize: '13px' }}>
            {activeState.largeFileMessage || 'This file is too large to open fully in the editor. Showing a preview of the first portion instead.'}
          </div>
          <textarea
            readOnly
            value={activeState.content}
            style={{
              flex: 1,
              width: '100%',
              padding: '12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-primary)',
              color: 'var(--text-primary)',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '13px',
              lineHeight: '1.5',
              resize: 'none',
              overflow: 'auto',
              whiteSpace: 'pre',
              wordWrap: 'normal'
            }}
          />
        </div>
      )}
      {!activeState.isLargeFile && (
        <div style={{ flex: 1, position: 'relative' }}>
          <DiffEditor
            key="workspace-diff-editor"
            height="100%"
            language={getLanguage(activeFile.name)}
            theme="vs-dark"
            original={diffOriginal}
            modified={activeState.content}
            originalModelPath={`${modelBasePath}#original`}
            modifiedModelPath={`${modelBasePath}#modified`}
            keepCurrentOriginalModel
            keepCurrentModifiedModel
            onMount={handleEditorDidMount}
            options={editorOptions}
          />
        </div>
      )}
    </div>
  );
};

export default CodeEditor;
