import React, { useState, useEffect, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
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


/** Stable Editor options — never recreate (avoids updateOptions mid-layout crashes). */
const STABLE_EDITOR_OPTIONS = {
  minimap: { enabled: true },
  fontSize: 14,
  fontFamily: 'JetBrains Mono, monospace',
  wordWrap: 'on',
  padding: { top: 16 },
  scrollBeyondLastLine: false,
  automaticLayout: true,
  renderLineHighlight: 'all',
};

const getLanguageFromName = (filename) => {
  if (!filename) return 'plaintext';
  if (filename.endsWith('.js') || filename.endsWith('.jsx')) return 'javascript';
  if (filename.endsWith('.ts') || filename.endsWith('.tsx')) return 'typescript';
  if (filename.endsWith('.py')) return 'python';
  if (filename.endsWith('.css')) return 'css';
  if (filename.endsWith('.html') || filename.endsWith('.htm')) return 'html';
  if (filename.endsWith('.json')) return 'json';
  if (filename.endsWith('.md')) return 'markdown';
  if (filename.endsWith('.sh') || filename.endsWith('.ps1')) return 'shell';
  return 'plaintext';
};

const CodeEditor = ({ activeFile, openFiles, onCloseFile, onSelectFile, currentChatId }) => {
  const [fileStates, setFileStates] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const changeListenerRef = useRef(null);
  const activeFilePathRef = useRef(null);
  const suppressModelChangeRef = useRef(false);
  const fileStatesRef = useRef(fileStates);
  const previewRafRef = useRef(null);
  const pendingPreviewUpdatesRef = useRef(new Map());
  /** Buffer preview payload until the Editor is mounted / file is active */
  const pendingStreamRef = useRef(null);
  const newFileDecorationsRef = useRef(null);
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
      isPendingPreview: false,
      isNewFile: false,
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
        isPendingPreview: false,
        isNewFile: false,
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

  const isMissingFileError = (msg) => typeof msg === 'string' && (msg.includes('ENOENT') || msg.includes('no such file'));

  const fetchOriginalFromDisk = useCallback(async (path) => {
    try {
      const existing = fileStatesRef.current[path];
      // Brand-new pending files must stay original='' (all green) — never pull disk baseline
      if (existing?.isNewFile) {
        updateFileState(path, { originalContent: '', isNewFile: true });
        return;
      }
      // Never clobber an active pending preview
      if (existing?.isPendingPreview && existing?.content) {
        return;
      }
      const res = await fetch(`http://localhost:3001/api/files/read?path=${encodeURIComponent(path)}`, {
        headers: { 'x-chat-id': currentChatId || '' }
      });
      if (res.status === 404) {
        updateFileState(path, {
          originalContent: '',
          isPendingPreview: existing?.isPendingPreview || false,
          isNewFile: !!existing?.isPendingPreview,
        });
        return;
      }
      const data = await res.json();
      if (!res.ok || data.error) {
        if (isMissingFileError(data.error)) {
          updateFileState(path, {
            originalContent: '',
            isPendingPreview: existing?.isPendingPreview || false,
            isNewFile: !!existing?.isPendingPreview,
          });
        }
        return;
      }
      if (data.existed === false || data.pending && data.existed === false) {
        updateFileState(path, {
          originalContent: '',
          isNewFile: true,
          isPendingPreview: true,
          content: data.content ?? existing?.content ?? '',
        });
        return;
      }
      // Pending edit: baseline is originalContent from API, not the proposed file body
      if (existing?.isPendingPreview || data.pending) {
        updateFileState(path, {
          originalContent: data.originalContent != null ? String(data.originalContent) : (data.content || ''),
          isNewFile: false,
        });
        return;
      }
      updateFileState(path, {
        originalContent: data.content || data.preview || '',
        isPendingPreview: false,
        isNewFile: false,
      });
    } catch {
      // Ignore transient read failures during preview streaming.
    }
  }, [currentChatId]);

  const releaseModelChangeSuppression = useCallback(() => {
    requestAnimationFrame(() => {
      suppressModelChangeRef.current = false;
    });
  }, []);

  const flushPendingStream = useCallback(() => {
    const pending = pendingStreamRef.current;
    if (!pending?.path) return;
    const { path, content, originalContent } = pending;
    const st = fileStatesRef.current[path] || {};
    const orig = st.isNewFile
      ? ''
      : (originalContent != null ? String(originalContent) : (st.originalContent ?? ''));
    updateFileState(path, {
      content: content ?? '',
      originalContent: orig,
      isDiffMode: true,
      isPendingPreview: true,
      isModified: false,
    });
    pendingStreamRef.current = null;
  }, []);


  const schedulePreviewStateUpdate = useCallback((path, streamContent, originalContent) => {
    pendingPreviewUpdatesRef.current.set(path, { content: streamContent, originalContent });
    if (previewRafRef.current !== null) return;
    previewRafRef.current = requestAnimationFrame(() => {
      previewRafRef.current = null;
      const updates = pendingPreviewUpdatesRef.current;
      pendingPreviewUpdatesRef.current = new Map();
      updates.forEach((payload, updatePath) => {
        const st = fileStatesRef.current[updatePath] || {};
        const orig = st.isNewFile ? '' : payload.originalContent;
        updateFileState(updatePath, {
          content: payload.content ?? '',
          ...(orig != null ? { originalContent: String(orig) } : {}),
          isDiffMode: true,
          isPendingPreview: true,
          ...(st.isNewFile ? { isNewFile: true, originalContent: '' } : {}),
        });
      });
    });
  }, [flushPendingStream]);

  const acceptPreviewForPath = useCallback(async (path) => {
    if (!path) return;

    const finishLocal = (fileContent) => {
      updateFileState(path, {
        content: fileContent,
        originalContent: fileContent,
        isDiffMode: false,
        isModified: false,
        isPendingPreview: false,
        isNewFile: false,
      });
    };

    try {
      const res = await fetch(`http://localhost:3001/api/files/read?path=${encodeURIComponent(path)}`, {
        headers: { 'x-chat-id': currentChatId || '' }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        const existing = fileStatesRef.current[path];
        finishLocal(existing?.content ?? '');
        return;
      }

      const fileContent = data.content || data.preview || '';
      updateFileState(path, {
        content: fileContent,
        originalContent: fileContent,
        isDiffMode: false,
        isModified: false,
        isPendingPreview: false,
        isNewFile: false,
        isLargeFile: !!data.truncated,
        largeFileMessage: data.message || (data.truncated ? `File preview truncated at ${Math.round((data.size || 0) / 1024)} KB.` : '')
      });
      
    } catch {
      const existing = fileStatesRef.current[path];
      finishLocal(existing?.content ?? '');
    }
  }, [currentChatId]);

  const loadFile = (force = false) => {
    if (activeFile) {
      const path = activeFile.path;
      const existing = fileStatesRef.current[path];
      if (!force && existing && (existing.isPendingPreview || existing.isDiffMode || existing.originalContent !== '')) {
        // Still try to push buffered preview into Monaco
        flushPendingStream();
        return;
      }

      fetch(`http://localhost:3001/api/files/read?path=${encodeURIComponent(path)}`, {
        headers: { 'x-chat-id': currentChatId || '' }
      })
        .then(async res => {
            const data = await res.json();
            // Race: a pending preview may have arrived while this fetch was in-flight
            const now = fileStatesRef.current[path];
            if (now?.isPendingPreview || now?.isDiffMode) {
              flushPendingStream();
              return;
            }
            if (!res.ok || data.error) {
                if (isMissingFileError(data.error)) {
                    updateFileState(path, {
                        content: now?.content || existing?.content || '',
                        originalContent: now?.originalContent ?? '',
                        isDiffMode: !!(now?.content || existing?.content),
                        isPendingPreview: !!(now?.content || existing?.content),
                        isLargeFile: false,
                        largeFileMessage: '',
                        isModified: false
                    });
                    flushPendingStream();
                    return;
                }
                console.error(data.error);
                updateFileState(path, {
                    content: 'Unable to open file: ' + data.error,
                    isLargeFile: false,
                    largeFileMessage: '',
                    isModified: false,
                    isPendingPreview: false
                });
                return;
            }

            const fileContent = data.content || data.preview || '';

            // Staged create/edit — render in IDE without the file living on disk yet
            if (data.pending) {
                const isNewFile = data.existed === false;
                const original = isNewFile
                  ? ''
                  : (data.originalContent != null ? String(data.originalContent) : '');
                updateFileState(path, {
                    content: fileContent,
                    originalContent: original,
                    isDiffMode: true,
                    isPendingPreview: true,
                    isNewFile,
                    isModified: false,
                    isLargeFile: false,
                    largeFileMessage: '',
                });
                pendingStreamRef.current = {
                    path,
                    content: fileContent,
                    originalContent: original,
                };
                flushPendingStream();
                return;
            }

            updateFileState(path, {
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
        const {
          path,
          content: streamContent,
          originalContent: providedOriginal,
          focus,
          existed,
          isNewFile: detailIsNew,
        } = e.detail || {};
        if (!path) return;
        const existing = fileStatesRef.current[path] || {};
        const isNewFile = detailIsNew === true
          || existed === false
          || (!!existing.isNewFile && existed !== true);
        const nextContent = streamContent ?? '';
        // New files: empty baseline so the whole buffer can paint green
        const nextOriginal = isNewFile
          ? ''
          : (providedOriginal != null ? String(providedOriginal) : (existing.originalContent ?? ''));

        updateFileState(path, {
          content: nextContent,
          originalContent: nextOriginal,
          isDiffMode: true,
          isPendingPreview: true,
          isModified: false,
          isNewFile,
        });

        // Background tabs: store state only — don't thrash Monaco when many files arrive
        if (path !== activeFilePathRef.current && focus === false) {
          return;
        }

        pendingStreamRef.current = {
          path,
          content: nextContent,
          originalContent: nextOriginal,
        };

        schedulePreviewStateUpdate(path, nextContent, nextOriginal);
        // React `value` owns content — flush only clears the buffer after state is applied
        flushPendingStream();

        // Never fetch disk original for brand-new files (would introduce red "deleted" empty line)
        if (!isNewFile && providedOriginal == null && (existing.originalContent === undefined || existing.originalContent === '')) {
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

        const activeHit = affectedPaths.includes(activeFilePathRef.current);
        if (activeHit) {
          suppressModelChangeRef.current = true;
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

        if (activeHit) releaseModelChangeSuppression();
    };

    const handleAcceptPreview = (e) => {
        const path = e.detail?.path;
        if (!path) return;
        acceptPreviewForPath(path);
    };

    const handleRequestEditorContent = (e) => {
        const path = e.detail?.path;
        if (!path) return;
        let content = null;
        if (path === activeFilePathRef.current && editorRef.current) {
            try {
                content = editorRef.current.getValue?.() ?? null;
            } catch (_) {
                content = null;
            }
        }
        if (content == null) {
            content = fileStatesRef.current[path]?.content ?? null;
        }
        window.dispatchEvent(new CustomEvent('editor-content-response', {
            detail: { path, content },
        }));
    };

    window.addEventListener('workspace-changed', handleWorkspaceChanged);
    window.addEventListener('preview-streaming-file-normalized', handlePreviewStreaming);
    window.addEventListener('discard-preview-file', handleDiscardPreview);
    window.addEventListener('accept-preview-file-normalized', handleAcceptPreview);
    window.addEventListener('request-editor-content', handleRequestEditorContent);
    return () => {
        window.removeEventListener('workspace-changed', handleWorkspaceChanged);
        window.removeEventListener('preview-streaming-file-normalized', handlePreviewStreaming);
        window.removeEventListener('discard-preview-file', handleDiscardPreview);
        window.removeEventListener('accept-preview-file-normalized', handleAcceptPreview);
        window.removeEventListener('request-editor-content', handleRequestEditorContent);
    };
  }, [activeFile?.path, currentChatId, fetchOriginalFromDisk, acceptPreviewForPath, schedulePreviewStateUpdate, flushPendingStream, releaseModelChangeSuppression]);

  useEffect(() => {
    activeFilePathRef.current = activeFile?.path ?? null;
    requestAnimationFrame(() => flushPendingStream());
  }, [activeFile?.path, flushPendingStream]);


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
    editorRef.current = editor;

    try {
      monaco.editor.defineTheme('deus-diff-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [],
        colors: {
          'editor.lineHighlightBackground': '#22c55e22',
        },
      });
      monaco.editor.setTheme('deus-diff-dark');
    } catch (_) { /* theme may already exist */ }

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      saveFileRef.current();
    });

    requestAnimationFrame(() => flushPendingStream());
  };

  useEffect(() => {
    return () => {
      changeListenerRef.current?.dispose();
      changeListenerRef.current = null;
      editorRef.current = null;
    };
  }, []);

  // Green whole-file tint for brand-new pending files (Editor, not DiffEditor — no view-zone crashes)
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = editor.getModel?.();
    if (!model || model.isDisposed?.()) return;

    if (!newFileDecorationsRef.current) {
      newFileDecorationsRef.current = editor.createDecorationsCollection?.() || null;
    }
    const collection = newFileDecorationsRef.current;
    if (!collection) return;

    if (!activeState.isNewFile) {
      try { collection.clear?.(); } catch { /* ignore */ }
      return;
    }

    try {
      const lineCount = model.getLineCount();
      if (!Number.isFinite(lineCount) || lineCount < 1) return;
      const endCol = model.getLineMaxColumn(lineCount) || 1;
      collection.set([{
        range: new monaco.Range(1, 1, lineCount, endCol),
        options: {
          isWholeLine: true,
          className: 'deus-new-file-line',
          marginClassName: 'deus-new-file-margin',
        },
      }]);
    } catch {
      /* ignore layout races */
    }
  }, [activeFile?.path, activeState.content, activeState.isNewFile]);

  const saveFileRef = useRef(async () => {});

  const saveFile = async () => {
    if (!activeFile || activeState.isLargeFile || !editorRef.current) return;
    setIsSaving(true);
    try {
      const value = editorRef.current.getValue?.() ?? activeState.content ?? '';
      const isPending = !!activeState.isPendingPreview;

      if (isPending) {
        window.dispatchEvent(new CustomEvent('sync-pending-file-content', {
          detail: { path: activeFile.path, content: value },
        }));
        updateFileState(activeFile.path, {
          content: value,
          originalContent: value,
          isDiffMode: true,
          isPendingPreview: true,
          isModified: false,
        });
      } else {
        await fetch('http://localhost:3001/api/files/write', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-chat-id': currentChatId || '' },
          body: JSON.stringify({ path: activeFile.path, content: value })
        });
        updateFileState(activeFile.path, {
            isModified: false,
            originalContent: value,
            content: value,
            isDiffMode: false,
        });
      }
    } catch(e) {
      console.error(e);
    }
    setIsSaving(false);
  };
  saveFileRef.current = saveFile;

  const exitDiffMode = (updates) => {
    if (!activeFile) return;
    updateFileState(activeFile.path, updates);
  };

  if (!activeFile) {
    return <MatrixPlaceholder />;
  }

  const isNewFile = !!activeState.isNewFile;
  const isEditPending = !!activeState.isPendingPreview && !isNewFile;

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
              <span style={{
                fontSize: '14px',
                whiteSpace: 'nowrap',
                color: fileState.isNewFile || (file.pending && file.pendingKind === 'create')
                  ? '#4ade80'
                  : (fileState.isPendingPreview || file.pending)
                    ? '#f87171'
                    : undefined,
                fontWeight: (file.pending || fileState.isPendingPreview) ? 650 : undefined,
              }}>
                {file.name}{(file.pending || fileState.isPendingPreview) ? ' •' : (isFileModified ? ' •' : '')}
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
          {activeState.isPendingPreview ? ' • pending — preview only (not on disk until Approve)' : ''}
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
        <div
          className={isNewFile ? 'deus-diff-new-file' : (isEditPending ? 'deus-diff-edit-file' : undefined)}
          style={{
            flex: 1,
            position: 'relative',
            background: isNewFile
              ? 'rgba(34, 197, 94, 0.08)'
              : (isEditPending ? 'rgba(248, 113, 113, 0.06)' : undefined),
          }}
        >
          <style>{`
            .deus-diff-new-file .deus-new-file-line {
              background: rgba(34, 197, 94, 0.28) !important;
            }
            .deus-diff-new-file .deus-new-file-margin {
              background: rgba(34, 197, 94, 0.45) !important;
              border-left: 3px solid #22c55e;
            }
            .deus-diff-edit-file .monaco-editor .margin {
              border-left: 3px solid #f87171;
            }
          `}</style>
          <Editor
            height="100%"
            language={getLanguageFromName(activeFile.name)}
            theme="deus-diff-dark"
            value={activeState.content ?? ''}
            onMount={handleEditorDidMount}
            onChange={(value) => handleEditorChange(value ?? '')}
            options={STABLE_EDITOR_OPTIONS}
          />
        </div>
      )}
    </div>
  );
};

export default CodeEditor;
