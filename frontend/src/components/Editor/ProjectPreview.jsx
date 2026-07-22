import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw, ExternalLink, Globe, ArrowLeft, ArrowRight } from 'lucide-react';

const DEFAULT_URL = 'http://127.0.0.1:3000';
const STORAGE_KEY = 'deus_project_preview_url';

const guessUrlFromTasks = (tasks) => {
    if (!Array.isArray(tasks)) return null;
    for (const t of tasks) {
        if (t.status !== 'running') continue;
        const cmd = String(t.command || '');
        const output = String(t.output || t.lastOutput || '');
        
        // Scan stdout/stderr output for running URLs (e.g., "Running on http://127.0.0.1:5000")
        const outputUrlMatch = output.match(/http:\/\/(?:127\.0\.0\.1|localhost):(\d{2,5})/i);
        if (outputUrlMatch && outputUrlMatch[1] !== '3001') {
            return `http://127.0.0.1:${outputUrlMatch[1]}`;
        }

        const portMatch = cmd.match(/(?:--port|PORT=|-p\s+|:)(\d{2,5})\b/i)
            || cmd.match(/\b(?:localhost|127\.0\.0\.1):(\d{2,5})\b/i);
        if (portMatch && portMatch[1] !== '3001') {
            return `http://127.0.0.1:${portMatch[1]}`;
        }
        if (/\b(flask|uvicorn|gunicorn|http\.server|python\s+-m\s+http\.server|app\.py|server\.js)\b/i.test(cmd)) return 'http://127.0.0.1:5000';
        if (/\b(vite|next\s+dev|npm\s+run\s+dev|yarn\s+dev)\b/i.test(cmd)) return 'http://127.0.0.1:5173';
        if (/\b(react-scripts|webpack-dev-server|npm\s+start|yarn\s+start)\b/i.test(cmd)) return 'http://127.0.0.1:3000';
    }
    return null;
};

/**
 * In-editor live preview of the project website (iframe).
 */
const ProjectPreview = ({ chatId }) => {
    const storageKey = `deus_project_preview_url_${chatId || 'default'}`;
    const [url, setUrl] = useState(() => {
        try { return localStorage.getItem(storageKey) || DEFAULT_URL; } catch (_) { return DEFAULT_URL; }
    });
    const [inputUrl, setInputUrl] = useState(url);
    const [frameKey, setFrameKey] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const iframeRef = useRef(null);
    // Mirror of `url` so checkPreview can read the current value without re-subscribing.
    const urlRef = useRef(url);
    useEffect(() => { urlRef.current = url; }, [url]);

    // Drop a stale workspace preview URL that no longer resolves (e.g. the index.html
    // was deleted or we switched to a workspace without one) so the iframe shows an
    // empty state instead of hammering the server with 404s.
    const clearPreview = useCallback(() => {
        setUrl('');
        setInputUrl('');
        setLoading(false);
        setError('');
        try { localStorage.removeItem(storageKey); } catch (_) {}
    }, [storageKey]);

    const applyUrl = useCallback((next) => {
        let u = String(next || '').trim();
        if (!u) return;
        if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
        setUrl(u);
        setInputUrl(u);
        setLoading(true);
        setError('');
        setFrameKey((k) => k + 1);
        try { localStorage.setItem(storageKey, u); } catch (_) {}
    }, [storageKey]);

    useEffect(() => {
        let cancelled = false;
        
        const checkPreview = async () => {
            try {
                // 1. HIGHEST PRIORITY: Check active running web server tasks (e.g. Flask on 5000, Express on 3000)
                const res = await fetch(`http://localhost:3001/api/tasks${chatId ? `?chatId=${chatId}` : ''}`);
                if (res.ok) {
                    const tasks = await res.json().catch(() => []);
                    const activeServerUrl = guessUrlFromTasks(tasks);
                    if (!cancelled && activeServerUrl) {
                        applyUrl(activeServerUrl);
                        return;
                    }
                }

                // 2. SECONDARY PRIORITY: Standalone workspace HTML file fallback
                const detectUrl = `http://localhost:3001/api/workspace/detect-preview${chatId ? `?chatId=${chatId}` : ''}`;
                const detectRes = await fetch(detectUrl, {
                    headers: chatId ? { 'x-chat-id': chatId } : {}
                });
                if (detectRes.ok) {
                    const data = await detectRes.json();
                    if (!cancelled && data?.url && data.type === 'html') {
                        applyUrl(data.url);
                        return;
                    }
                }

                // 3. NO preview available in this workspace. If the iframe is still pointing
                // at a workspace file from a previous chat/workspace, it no longer exists —
                // clear it so we show an empty state instead of looping 404s.
                if (!cancelled && /^https?:\/\/localhost:3001\/workspace\//i.test(urlRef.current || '')) {
                    clearPreview();
                }
            } catch (_) { /* ignore */ }
        };

        const handleOpenPreviewUrl = (e) => {
            if (e.detail) {
                applyUrl(e.detail);
            }
        };
        window.addEventListener('open-preview-url', handleOpenPreviewUrl);

        checkPreview();

        // Connect WS to listen for newly created HTML files in the workspace
        let ws;
        try {
            ws = new WebSocket('ws://localhost:3001/api/fs-events');
            ws.onmessage = (msg) => {
                try {
                    const data = JSON.parse(msg.data);
                    if (data?.type === 'fs-event' && (data.event === 'add' || data.event === 'change') && data.path?.endsWith('.html')) {
                        checkPreview();
                    }
                } catch (_) {}
            };
        } catch (_) {}

        return () => {
            cancelled = true;
            window.removeEventListener('open-preview-url', handleOpenPreviewUrl);
            if (ws) ws.close();
        };
    }, [chatId, applyUrl, clearPreview]);

    const refresh = () => {
        setLoading(true);
        setError('');
        setFrameKey((k) => k + 1);
    };

    return (
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: '#0c0c0e' }}>
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 10px',
                borderBottom: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                flexShrink: 0,
            }}>
                <Globe size={14} style={{ color: '#60a5fa', flexShrink: 0 }} />
                <button
                    type="button"
                    title="Back"
                    onClick={() => { try { iframeRef.current?.contentWindow?.history?.back(); } catch (_) {} }}
                    style={{ padding: 4, color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex' }}
                >
                    <ArrowLeft size={14} />
                </button>
                <button
                    type="button"
                    title="Forward"
                    onClick={() => { try { iframeRef.current?.contentWindow?.history?.forward(); } catch (_) {} }}
                    style={{ padding: 4, color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex' }}
                >
                    <ArrowRight size={14} />
                </button>
                <button
                    type="button"
                    title="Refresh"
                    onClick={refresh}
                    style={{ padding: 4, color: 'var(--text-secondary)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex' }}
                >
                    <RefreshCw size={14} className={loading ? undefined : undefined} style={loading ? { animation: 'spin 1s linear infinite' } : undefined} />
                </button>
                <form
                    onSubmit={(e) => { e.preventDefault(); applyUrl(inputUrl); }}
                    style={{ flex: 1, display: 'flex', minWidth: 0 }}
                >
                    <input
                        value={inputUrl}
                        onChange={(e) => setInputUrl(e.target.value)}
                        placeholder="http://127.0.0.1:5000"
                        spellCheck={false}
                        style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '6px 10px',
                            fontSize: 12,
                            fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                            borderRadius: 6,
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-primary)',
                            outline: 'none',
                        }}
                    />
                </form>
                <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open in browser"
                    style={{ padding: 4, color: 'var(--text-secondary)', display: 'flex' }}
                >
                    <ExternalLink size={14} />
                </a>
            </div>

            <div style={{ flex: 1, position: 'relative', minHeight: 0, background: '#0a0a0c', display: 'flex', flexDirection: 'column' }}>
                {loading && (
                    <div style={{
                        position: 'absolute', inset: 0, zIndex: 2,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'rgba(12,12,14,0.55)', color: '#e4e4e7', fontSize: 13,
                    }}>
                        Loading preview…
                    </div>
                )}
                {error && (
                    <div style={{
                        position: 'absolute', inset: 0, zIndex: 2,
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                        gap: 8, background: 'var(--bg-primary)', color: 'var(--text-secondary)', fontSize: 13, padding: 24, textAlign: 'center',
                    }}>
                        <Globe size={28} style={{ opacity: 0.5 }} />
                        <div>{error}</div>
                        <div style={{ fontSize: 11, opacity: 0.7 }}>
                            Make sure the project server is running, then refresh. Edit the URL above if needed.
                        </div>
                        <button
                            type="button"
                            onClick={refresh}
                            style={{
                                marginTop: 8, padding: '6px 14px', borderRadius: 6,
                                border: '1px solid var(--border-color)', background: 'var(--bg-tertiary)',
                                color: 'var(--text-primary)', cursor: 'pointer', fontSize: 12,
                            }}
                        >
                            Retry
                        </button>
                    </div>
                )}
                {url ? (
                    <iframe
                        key={frameKey}
                        ref={iframeRef}
                        title="Project preview"
                        src={url}
                        onLoad={() => { setLoading(false); setError(''); }}
                        onError={() => {
                            setLoading(false);
                            setError('Could not load this URL (server down or blocked by the browser).');
                        }}
                        style={{ width: '100%', height: '100%', border: 'none', display: 'block', background: 'transparent', flex: 1 }}
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
                    />
                ) : (
                    <div style={{
                        position: 'absolute', inset: 0,
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                        gap: 8, color: 'var(--text-secondary)', fontSize: 13, padding: 24, textAlign: 'center',
                    }}>
                        <Globe size={28} style={{ opacity: 0.4 }} />
                        <div>No preview yet</div>
                        <div style={{ fontSize: 11, opacity: 0.7 }}>
                            Run a dev server or create an HTML file in the workspace, or type a URL above.
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProjectPreview;
