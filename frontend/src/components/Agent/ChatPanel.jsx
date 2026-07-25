import React, { useState, useEffect, useRef } from 'react';
import { Send, Cpu, User, Wrench, ChevronDown, ChevronRight, Clock, Loader, Copy, Trash2, Edit3, Check, X, RotateCcw, Square, Shield, ShieldAlert, Settings, Zap, Play, Pause, Globe, Image as ImageIcon, Code, AlignLeft, Video, Terminal, AlertTriangle, KeyRound, Timer, WifiOff, Boxes, Sparkles, Brain, LineChart, Volume2, VolumeX, Paperclip, FileText } from 'lucide-react';

/** Strip markdown/code to plain text for natural text-to-speech. */
const toPlainSpeech = (md) => String(md || '')
    .replace(/```[\s\S]*?```/g, ' (code block) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/[*_~>#]/g, '')
    .replace(/\r?\n{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
import { safeStorage } from '../../utils/storage';
import { createManagedSocket } from '../../utils/managedSocket';
import { stripAnsi, formatTerminalDisplay, cleanToolResultInContent } from '../../utils/terminalDisplay';
import { buildTradingChartHtml, tryParseTradingChartConfig, DEUS_CHART_WRAPPER_STYLE, DEUS_CHART_IFRAME_STYLE } from '../../utils/tradingChart';
import RunningTasks from './RunningTasks';
import PlanChecklist from './PlanChecklist';
import GlobalTaskDock from '../GlobalTaskDock';
import PendingFileWriteCard from './PendingFileWriteCard';
import PendingCommandCard from './PendingCommandCard';
import AsciiBackground from '../Sidebar/AsciiBackground';

const TERMINAL_SHELL_STORAGE_KEY = 'deus_terminal_shell';

const TERMINAL_SHELL_OPTIONS = [
    { id: 'default', label: 'System default' },
    { id: 'powershell', label: 'PowerShell' },
    { id: 'cmd', label: 'CMD' },
    { id: 'wsl', label: 'WSL (Ubuntu/bash)' },
    { id: 'bash', label: 'Bash' },
    { id: 'gitbash', label: 'Git Bash' },
];

const getTerminalShellLabel = (shellId) =>
    TERMINAL_SHELL_OPTIONS.find(o => o.id === shellId)?.label || 'PowerShell';

const ChatTextArea = ({ value, onChange, onEnter, placeholder, style, disabled }) => {
    const [local, setLocal] = useState(value);
    const timeoutRef = useRef(null);

    useEffect(() => {
        setLocal(value);
    }, [value]);

    const handleChange = (e) => {
        const val = e.target.value;
        setLocal(val);
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
            onChange(val);
        }, 150); // 150ms debounce prevents main-thread block during typing
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            onChange(local);
            if (onEnter) onEnter(local);
        }
    };

    return (
        <textarea
            dir="auto"
            value={local}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            style={style}
            disabled={disabled}
        />
    );
};

const MAX_PREVIEW_STREAM_BYTES = 256 * 1024; // 256 KB

const FILE_WRITE_TOOLS = [
    'write_file', 'write_to_file', 'multi_replace_file_content', 'replace_file_content',
    'write', 'edit', 'delete', 'strreplace', 'apply_patch', 'applypatch',
];

/** System actions that always require user approval before running */
const SYSTEM_RUN_TOOLS = [
    'run_terminal_command', 'run_command', 'shell',
    'create_folder', 'delete_file', 'move_file',
    'manage_running_tasks', 'manage_background_tasks', 'manage_task',
];

const getFileToolPath = (tool) => {
    if (!tool?.function) return null;
    try {
        const args = typeof tool.function.arguments === 'string'
            ? JSON.parse(tool.function.arguments || '{}')
            : (tool.function.arguments || {});
        return args.path || args.TargetFile || args.file || null;
    } catch (e) {
        return null;
    }
};

const getMsgToolCalls = (msg) => msg?.toolCalls || msg?.tool_calls || [];

const nowIso = () => new Date().toISOString();

const formatMsgTime = (iso) => {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
        return '';
    }
};

const formatDurationMs = (ms) => {
    if (ms == null || Number.isNaN(ms) || ms < 0) return '';
    const s = ms / 1000;
    if (s < 60) return `${s.toFixed(1)}s`;
    const m = Math.floor(s / 60);
    const rem = Math.round(s % 60);
    return `${m}m ${rem}s`;
};

const getToolDurationLabel = (tool, timings = {}, now = Date.now()) => {
    if (tool?.durationMs != null) return formatDurationMs(tool.durationMs);
    const t = timings[tool?.id] || timings[tool?.pendingWriteId];
    if (!t?.startedAt) return '';
    // Prefer frozen end; never keep counting while waiting for user Approve
    const end = t.endedAt != null ? t.endedAt : now;
    return formatDurationMs(end - t.startedAt);
};

/** Freeze AI-work timer when a tool is proposed and waiting for Approve (not while executing). */
const freezeToolTimingIfAwaitingApproval = (toolCalls, markToolTiming, toolTimingsRef) => {
    (toolCalls || []).forEach((t) => {
        const tid = t?.id || t?.pendingWriteId;
        if (!tid) return;
        if (t.userAction || t.result !== undefined) return;
        const st = String(t.status || '').toLowerCase();
        if (st === 'running') return;
        const timing = toolTimingsRef?.current?.[String(tid)];
        const startedAt = timing?.startedAt || Date.now();
        const endedAt = timing?.endedAt || Date.now();
        if (t.durationMs == null) t.durationMs = Math.max(0, endedAt - startedAt);
        markToolTiming(tid, 'end');
    });
};

/** Short action label for chat/terminal chrome (never the raw command). */
const getToolActionTitle = (funcName, args = {}, { pending = false, rejected = false, isBackground = false } = {}) => {
    const name = funcName || 'tool';
    if (rejected) {
        if (['run_terminal_command', 'run_command', 'shell', 'Bash', 'Shell', 'bash'].includes(name)) return 'Command rejected';
        if (name === 'create_folder') return 'Folder create rejected';
        if (name === 'delete_file' || name === 'delete') return 'Delete rejected';
        if (name === 'move_file') return 'Move rejected';
        if (name === 'list_files') return 'List rejected';
        return 'Action rejected';
    }
    if (['run_terminal_command', 'run_command', 'shell', 'Bash', 'Shell', 'bash'].includes(name)) {
        if (isBackground) return pending ? 'Start running task' : 'Running task';
        return pending ? 'Approve command' : 'Ran command';
    }
    if (name === 'create_folder') return pending ? 'Create folder' : 'Created folder';
    if (name === 'delete_file' || name === 'delete') return pending ? 'Delete file' : 'Deleted file';
    if (name === 'move_file') return pending ? 'Move file' : 'Moved file';
    if (name === 'list_files') return pending ? 'List files' : 'Listed files';
    if (name === 'manage_running_tasks' || name === 'manage_background_tasks' || name === 'manage_task') {
        return pending ? 'Manage running tasks' : 'Managed running tasks';
    }
    if (FILE_WRITE_TOOLS.includes(name)) {
        const path = args.path || args.TargetFile || '';
        const base = String(path).split(/[/\\]/).pop() || 'file';
        if (name === 'delete') return pending ? `Will delete file: ${base}` : `Deleted file: ${base}`;
        return pending ? (args && (args.content != null || args.fileText != null) ? `Will edit file: ${base}` : `Will edit file: ${base}`) : `Saved file: ${base}`;
    }
    return pending ? `Approve: ${name}` : `Used: ${name}`;
};

/** Merge a streamed/WS tool into the list while preserving AI order. */
const upsertToolCall = (toolCalls, incoming) => {
    const list = Array.isArray(toolCalls) ? [...toolCalls] : [];
    if (!incoming) return list;

    const id = String(incoming.id || incoming.call_id || incoming.callId || '');
    const name = incoming.function?.name || incoming.name || 'tool';
    let args = incoming.function?.arguments ?? incoming.args ?? incoming.arguments ?? '{}';
    if (typeof args === 'object' && args !== null) {
        try { args = JSON.stringify(args); } catch (_) { args = '{}'; }
    }
    if (typeof args !== 'string') args = '{}';

    const status = String(incoming.status || '').toLowerCase();
    const isFileWrite = FILE_WRITE_TOOLS.includes(name);
    // Cursor shell/read already ran — don't show as awaiting approval.
    // File writes stay pending until the user approves the staged change.
    let result = incoming.result;
    if (result === undefined && !isFileWrite) {
        if (status === 'completed' || status === 'success') result = 'Completed';
        else if (status === 'error' || status === 'failed') result = 'Error';
    }

    const entry = {
        id: id || `tool-${Date.now()}-${list.length}`,
        type: 'function',
        function: { name, arguments: args },
        status: incoming.status,
        result,
        userAction: incoming.userAction,
        pendingWriteId: incoming.pendingWriteId,
        originalContent: incoming.originalContent,
        diff: incoming.diff,
        isManual: incoming.isManual,
        durationMs: incoming.durationMs,
    };

    const idx = id
        ? list.findIndex(t => t.id && String(t.id) === id)
        : -1;
    if (idx >= 0) {
        const prev = list[idx];
        list[idx] = {
            ...prev,
            ...entry,
            function: {
                name: entry.function.name || prev.function?.name || 'tool',
                arguments: (args && args !== '{}') ? args : (prev.function?.arguments || '{}'),
            },
            result: entry.result !== undefined ? entry.result : prev.result,
            userAction: entry.userAction || prev.userAction,
            pendingWriteId: entry.pendingWriteId || prev.pendingWriteId,
            originalContent: entry.originalContent != null ? entry.originalContent : prev.originalContent,
            durationMs: entry.durationMs != null ? entry.durationMs : prev.durationMs,
        };
        return list;
    }
    list.push(entry);
    return list;
};

const discardPreviewFile = (tool) => {
    const path = getFileToolPath(tool);
    if (path) {
        window.dispatchEvent(new CustomEvent('discard-preview-file', { detail: { path } }));
    }
};

const isFileWriteSuccess = (result) => {
    if (result === undefined || result === null) return false;
    if (typeof result === 'string' && /error/i.test(result)) return false;
    return true;
};

const acceptPreviewFile = (tool) => {
    const path = getFileToolPath(tool);
    if (path) {
        window.dispatchEvent(new CustomEvent('accept-preview-file', { detail: { path } }));
    }
};

const closeDeletedFile = (tool) => {
    if (tool?.function?.name !== 'delete_file') return;
    const path = getFileToolPath(tool);
    if (!path) return;
    const result = typeof tool.result === 'string' ? tool.result : '';
    if (result && /error/i.test(result)) return;
    window.dispatchEvent(new CustomEvent('discard-preview-file', {
        detail: { path, isDirectory: true }
    }));
};

const isMissingFileError = (msg) => typeof msg === 'string' && (msg.includes('ENOENT') || msg.includes('no such file'));

const formatTerminalToolDetails = (raw) => formatTerminalDisplay(raw);

const openTerminalForTool = (toolCallId) => {
    window.dispatchEvent(new CustomEvent('open-terminal', { detail: { expand: true, toolCallId } }));
    window.dispatchEvent(new CustomEvent('focus-agent-terminal', { detail: { toolCallId } }));
};

const parseToolArgs = (args) => {
    if (!args) return {};
    if (typeof args === 'object') return args;
    try { return JSON.parse(args); } catch (e) { return {}; }
};

const openedPreviewPaths = new Set();

const resetPreviewStreamingSession = () => {
    openedPreviewPaths.clear();
    window.lastOpenedPath = null;
    window.lastOpenedContent = null;
};

const ensurePreviewFileOpen = (targetPath, onOpenFile) => {
    if (!targetPath || openedPreviewPaths.has(targetPath)) return;
    openedPreviewPaths.add(targetPath);
    if (onOpenFile) {
        const name = targetPath.split(/[/\\]/).pop();
        onOpenFile({ path: targetPath, name, isFile: true });
    }
};

const dispatchPreviewStreaming = (targetPath, content) => {
    if (!targetPath) return;
    if (window.lastOpenedPath === targetPath && window.lastOpenedContent === content) return;
    window.lastOpenedPath = targetPath;
    window.lastOpenedContent = content;
    window.dispatchEvent(new CustomEvent('preview-streaming-file', { detail: { path: targetPath, content } }));
};

const openFilePreviewFromTool = (tool, onOpenFile) => {
    if (!tool?.function || !FILE_WRITE_TOOLS.includes(tool.function.name)) return;
    const args = parseToolArgs(tool.function.arguments);
    const targetPath = args.path || args.TargetFile;
    const content = args.content || args.fileText || args.CodeContent || args.ReplacementContent || '';
    if (!targetPath) return;

    ensurePreviewFileOpen(targetPath, onOpenFile);
    dispatchPreviewStreaming(targetPath, content);
    // Mark in-editor tab as a temporary pending document (Cursor-style)
    window.dispatchEvent(new CustomEvent('pending-file-preview', {
        detail: { path: targetPath, content, pending: true },
    }));
};

const parseStreamingToolPreview = (tool) => {
    if (!tool?.function) return null;
    const funcName = tool.function.name;
    if (!FILE_WRITE_TOOLS.includes(funcName)) return null;

    const args = parseToolArgs(tool.function.arguments);
    const path = args.path || args.TargetFile;
    if (!path) return null;

    let content = args.content || args.CodeContent || args.ReplacementContent || '';
    const originalLength = content.length;
    if (content.length > MAX_PREVIEW_STREAM_BYTES) {
        content = content.slice(0, MAX_PREVIEW_STREAM_BYTES) + `\n\n[Preview truncated: first ${MAX_PREVIEW_STREAM_BYTES} bytes of ${originalLength} bytes.]`;
    }
    return { path, content, truncated: originalLength > MAX_PREVIEW_STREAM_BYTES, originalSize: originalLength };
};

const prepareMessagesForChatApi = (msgs) => {
    return msgs.map((msg) => {
        const out = { role: msg.role, content: msg.content ?? '' };
        const rawToolCalls = msg.tool_calls || msg.toolCalls;
        if (rawToolCalls?.length) {
            out.tool_calls = rawToolCalls.map((t) => {
                let args = t.function?.arguments;
                if (typeof args === 'object' && args !== null) {
                    args = JSON.stringify(args);
                } else if (typeof args !== 'string') {
                    args = '{}';
                }
                return {
                    id: t.id,
                    type: 'function',
                    function: {
                        name: t.function?.name,
                        arguments: args
                    },
                    ...(t.result !== undefined ? { result: t.result } : {}),
                    ...(t.userAction ? { userAction: t.userAction } : {}),
                    ...(t.pendingWriteId ? { pendingWriteId: t.pendingWriteId } : {}),
                    ...(t.isManual ? { isManual: true } : {})
                };
            });
        }
        return out;
    });
};

const getModelCapabilities = (model, provider) => {
    if (!model) return [];
    const caps = [];
    const lower = String(model).toLowerCase();
    const prov = String(provider || '').toLowerCase();
    const seen = new Set();
    const add = (id, label, icon) => {
        if (seen.has(id)) return;
        seen.add(id);
        caps.push({ id, label, icon });
    };

    add('text', 'Text Generation', <AlignLeft size={12} />);

    if (/code|coder|codestral|starcoder|devstral|granite|phind|wizard|qwen.*(?:coder|code)|deepseek|gpt-|claude|gemini|grok|composer|command|llama|mixtral|mistral|gemma|phi-|vicuna|hermes|dolphin|solar|yi-|ministral|falcon|nemotron|granite/i.test(lower) || prov === 'local') {
        add('code', 'Code Development', <Code size={12} />);
    }

    if (/gpt-4|gpt-3\.5|gpt-5|\bo[134][-\s]?|claude-3|claude-4|claude-opus|claude-sonnet|claude-haiku|gemini-1\.5|gemini-2|gemini-exp|gemini-pro|gemini-flash|grok|composer|command-r|mistral-large|mixtral|deepseek-chat|llama-3|llama-4|qwen2|qwen3|tool|function/i.test(lower)) {
        add('tools', 'Function Calling', <Wrench size={12} />);
    }

    if (/vision|gpt-4o|gpt-4-turbo|gpt-4\.1|claude-3|claude-4|claude-opus|claude-sonnet|gemini-1\.5|gemini-2|gemini-pro|gemini-flash|llava|bakllava|pixtral|qwen.*vl|minicpm-v|moondream|4v|multimodal|llama-3\.2|llama-4/i.test(lower)) {
        add('vision', 'Vision', <ImageIcon size={12} />);
    }

    if (/reason|deepseek-r1|deepseek-reasoner|\bo1\b|\bo3\b|\bo4\b|qwq|think|r1-/i.test(lower)) {
        add('reasoning', 'Advanced Reasoning', <Brain size={12} />);
    }

    if (/sora|runway|veo|video-gen|luma|kling/i.test(lower)) {
        add('video', 'Video Generation', <Video size={12} />);
    }

    return caps;
};
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const ThinkingIndicator = ({ elapsed }) => {
    const [dots, setDots] = useState('');
    useEffect(() => {
        const i = setInterval(() => setDots(d => d.length >= 3 ? '' : d + '.'), 500);
        return () => clearInterval(i);
    }, []);
    return (
        <div style={{ display: 'flex', gap: '12px', animation: 'fadeIn 0.3s ease' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'var(--bg-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Loader size={14} style={{ animation: 'spin 1.5s linear infinite' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '14px', color: 'var(--text-muted)', background: 'var(--bg-tertiary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span>Thinking{dots}</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', background: 'var(--bg-primary)', padding: '2px 8px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={10} /> {elapsed}s
                    </span>
                </div>
            </div>
        </div>
    );
};

const ActionBar = ({ isUser, content, onCopy, onDelete, onEdit, onRewind, ttsEnabled = true }) => {
    const [copied, setCopied] = useState(false);
    const [speaking, setSpeaking] = useState(false);
    const handleCopy = () => {
        navigator.clipboard.writeText(content);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
        if (onCopy) onCopy();
    };
    const handleSpeak = () => {
        if (typeof window === 'undefined' || !window.speechSynthesis) return;
        if (window.speechSynthesis.speaking) {
            window.speechSynthesis.cancel();
            setSpeaking(false);
            if (speaking) return; // this message was the one speaking → just stop
        }
        const text = toPlainSpeech(content);
        if (!text) return;
        const u = new SpeechSynthesisUtterance(text);
        u.onend = () => setSpeaking(false);
        u.onerror = () => setSpeaking(false);
        setSpeaking(true);
        window.speechSynthesis.speak(u);
    };
    // Stop any speech if this bubble unmounts
    useEffect(() => () => { if (speaking && window.speechSynthesis) window.speechSynthesis.cancel(); }, [speaking]);
    const btnStyle = { padding: '4px', color: 'var(--text-muted)', background: 'transparent', borderRadius: '4px', display: 'flex', alignItems: 'center', transition: 'all 0.15s', opacity: 1, border: 'none', cursor: 'pointer' };
    return (
        <div 
            style={{ 
                display: 'flex', gap: '4px', opacity: 0, transition: 'opacity 0.15s',
                marginTop: '4px',
                alignSelf: isUser ? 'flex-end' : 'flex-start',
            }} 
            className="msg-actions"
        >
            <button onClick={handleCopy} style={btnStyle} title="Copy" onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}>{copied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}</button>
            {!isUser && ttsEnabled && <button onClick={handleSpeak} style={{ ...btnStyle, color: speaking ? 'var(--accent-primary)' : 'var(--text-muted)' }} title={speaking ? 'Stop reading' : 'Read aloud'} onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'} onMouseOut={e => e.currentTarget.style.color = speaking ? 'var(--accent-primary)' : 'var(--text-muted)'}>{speaking ? <Square size={14} fill="currentColor" /> : <Volume2 size={14} />}</button>}
            {isUser && onEdit && <button onClick={onEdit} style={btnStyle} title="Edit" onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}><Edit3 size={14} /></button>}
            {onRewind && <button onClick={onRewind} style={btnStyle} title="Rewind to here" onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}><RotateCcw size={14} /></button>}
            {onDelete && <button onClick={onDelete} style={btnStyle} title="Delete" onMouseOver={e => e.currentTarget.style.color = 'var(--danger)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}><Trash2 size={14} /></button>}
        </div>
    );
};

/** Persistent read-aloud controls shown under an AI message (play / pause / stop). */
const TtsControls = ({ text }) => {
    const [state, setState] = useState('idle'); // idle | playing | paused
    const supported = typeof window !== 'undefined' && !!window.speechSynthesis;
    useEffect(() => () => { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {} }, []);
    if (!supported) return null;
    const play = () => {
        const clean = toPlainSpeech(text);
        if (!clean) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clean);
        u.onend = () => setState('idle');
        u.onerror = () => setState('idle');
        window.speechSynthesis.speak(u);
        setState('playing');
    };
    const pill = (onClick, title, icon, label, active) => (
        <button
            onClick={onClick}
            title={title}
            style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, color: active ? 'var(--accent-primary)' : 'var(--text-muted)', background: 'transparent', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '3px 9px' }}
            onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'}
            onMouseOut={e => e.currentTarget.style.color = active ? 'var(--accent-primary)' : 'var(--text-muted)'}
        >
            {icon}{label && <span>{label}</span>}
        </button>
    );
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8 }}>
            {state === 'idle' && pill(play, 'Read aloud', <Volume2 size={12} />, 'Read aloud', false)}
            {state === 'playing' && (
                <>
                    {pill(() => { window.speechSynthesis.pause(); setState('paused'); }, 'Pause', <Pause size={12} />, 'Pause', true)}
                    {pill(() => { window.speechSynthesis.cancel(); setState('idle'); }, 'Stop', <Square size={12} fill="currentColor" />, null, true)}
                </>
            )}
            {state === 'paused' && (
                <>
                    {pill(() => { window.speechSynthesis.resume(); setState('playing'); }, 'Resume', <Play size={12} />, 'Resume', true)}
                    {pill(() => { window.speechSynthesis.cancel(); setState('idle'); }, 'Stop', <Square size={12} fill="currentColor" />, null, true)}
                </>
            )}
        </div>
    );
};

const normalizeTradingChartMarkdown = (content) => {
    if (!content || typeof content !== 'string') return content || '';
    let text = content;

    text = text.replace(/```(\w*)\r?\n([\s\S]*?)```/g, (full, _lang, body) => {
        const config = tryParseTradingChartConfig(body);
        if (!config) return full;
        return '```trading\n' + JSON.stringify(config) + '\n```';
    });

    // Only process bare JSON lines if they are not already inside a code block
    let inCodeBlock = false;
    text = text.split('\n').map((line) => {
        if (line.trim().startsWith('```')) {
            inCodeBlock = !inCodeBlock;
            return line;
        }
        if (inCodeBlock) return line;

        const trimmed = line.trim();
        if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return line;
        const config = tryParseTradingChartConfig(trimmed);
        if (!config) return line;
        return '```trading\n' + JSON.stringify(config) + '\n```';
    }).join('\n');

    return text;
};

const renderTradingChartEmbed = (config) => {
    let chartHtml = '';
    try {
        chartHtml = buildTradingChartHtml(config);
    } catch (e) {
        chartHtml = `<!DOCTYPE html><html><body><div style="color:#f23645; font-family:monospace; padding:20px;">[DEUS Engine] Failed to parse Trading data: ${e.message}</div></body></html>`;
    }
    return (
        <div className="deus-chart-embed deus-trading-chart" style={DEUS_CHART_WRAPPER_STYLE}>
            <iframe srcDoc={chartHtml} className="deus-chart-frame" style={DEUS_CHART_IFRAME_STYLE} title="DEUS Trading Engine" sandbox="allow-scripts allow-same-origin" />
        </div>
    );
};

const cleanAssistantDisplayContent = (content) => {
    if (!content || typeof content !== 'string') return content || '';
    let text = content;
    text = text.replace(/<tool>[\s\S]*?(?:<\/tool>|$)/gi, '');
    text = text.replace(/<channel\|>\s*/gi, '');
    text = text.replace(/\*Preparing tools\.\.\.\*/g, '');
    text = text.replace(/\[Executed Tool:[^\]]+\]/g, '');
    // Flatten single-line tool noise blocks — keep anything that looks like chart JSON
    text = text.replace(/```(\w*)\r?\n([^\n`]+)\r?\n```/g, (full, lang, inner) => {
        if (lang === 'trading' || tryParseTradingChartConfig(inner.trim())) return full;
        return '`' + inner + '`';
    });
    text = text.replace(/ ▍$/g, '');
    text = text.replace(/\n{3,}/g, '\n\n');
    text = cleanToolResultInContent(text);
    text = normalizeTradingChartMarkdown(text);
    return text.trim();
};

const parseContent = (content) => {
    if (typeof content !== 'string') {
        let stringContent = '';
        try { stringContent = JSON.stringify(content); } catch(e) {}
        return { thinking: null, actualContent: stringContent };
    }
    const thinkMatch = content.match(/<think>([\s\S]*?)(?:<\/think>|$)/);
    if (thinkMatch) {
        return {
            thinking: thinkMatch[1].trim(),
            actualContent: cleanAssistantDisplayContent(content.replace(/<think>[\s\S]*?(?:<\/think>|$)/, ''))
        };
    }
    return { thinking: null, actualContent: cleanAssistantDisplayContent(content) };
};

const ERROR_KIND_META = {
    quota: { Icon: Timer, accent: '#f59e0b' },
    auth: { Icon: KeyRound, accent: '#ef4444' },
    model: { Icon: Boxes, accent: '#8b5cf6' },
    network: { Icon: WifiOff, accent: '#38bdf8' },
    error: { Icon: AlertTriangle, accent: '#ef4444' },
};

const deriveErrorInfoFromText = (text, provider) => {
    const t = (text || '').toLowerCase();
    // Ollama models don't have quotas — never classify local model errors as rate-limit issues
    if (provider !== 'ollama' && (t.includes('quota') || t.includes('rate limit') || t.includes('429') || t.includes('resource_exhausted') || t.includes('usage limit'))) {
        return { kind: 'quota', title: 'Rate Limit / Quota', detail: t, hint: 'Wait a bit and retry, or check your API setup.' };
    }
    if (t.includes('api key') || t.includes('unauthorized') || t.includes('401') || t.includes('403')) {
        return { kind: 'auth', title: 'Invalid or missing API key', detail: 'The provider could not authenticate the request.', hint: 'Check your API key in Settings.' };
    }
    if (provider === 'ollama' && (t.includes('econnrefused') || t.includes('fetch failed') || t.includes('network') || t.includes('timeout') || t.includes('connection'))) {
        return { kind: 'network', title: 'Ollama Connection Issue', detail: 'Could not reach the local Ollama server.', hint: 'Ensure Ollama is running locally (e.g. `ollama serve`) and the model is downloaded.' };
    }
    return { kind: 'error', title: 'Something went wrong', detail: text || 'An unexpected error occurred.', hint: '' };
};

const sanitizeErrorInfo = (info, provider) => {
    if (!info) return null;
    // Local Ollama models do not have quotas; if the backend mistakenly identified an error
    // as a quota error due to matching keywords, downgrade it to a generic local-model error.
    if (provider === 'ollama' && info.kind === 'quota') {
        return {
            kind: 'error',
            title: 'Ollama Error',
            detail: info.detail || 'An error occurred with the local Ollama model.',
            hint: 'Check if Ollama is running and the model is available. Try running `ollama serve` and `ollama list` to verify.'
        };
    }
    return info;
};

const ErrorCard = ({ info, fallbackText, onRetry, provider }) => {
    const actualProvider = info?.provider || provider;
    const data = sanitizeErrorInfo(info, actualProvider) || deriveErrorInfoFromText(fallbackText, actualProvider);
    const meta = ERROR_KIND_META[data.kind] || ERROR_KIND_META.error;
    const { Icon, accent } = meta;
    return (
        <div style={{
            border: `1px solid ${accent}55`,
            background: `linear-gradient(180deg, ${accent}14, transparent)`,
            borderLeft: `3px solid ${accent}`,
            borderRadius: 'var(--radius-md)',
            padding: '12px 14px',
            display: 'flex',
            gap: '12px',
            alignItems: 'flex-start',
            maxWidth: '100%'
        }}>
            <div style={{ flexShrink: 0, width: 30, height: 30, borderRadius: '8px', background: `${accent}22`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: accent }}>
                <Icon size={16} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>{data.title}</div>
                {data.detail && <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5, wordBreak: 'break-word' }}>{data.detail}</div>}
                {data.hint && (
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5, marginTop: '2px' }}>
                        <span style={{ color: accent, fontWeight: 600 }}>Tip: </span>{data.hint}
                    </div>
                )}
                {(data.kind === 'quota' && data.retryAfter) ? (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>Suggested wait: ~{Math.ceil(parseFloat(data.retryAfter))}s</div>
                ) : null}
                {onRetry && (
                    <button onClick={onRetry} style={{ marginTop: '6px', alignSelf: 'flex-start', padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px', background: `${accent}1f`, color: accent, border: `1px solid ${accent}55`, borderRadius: '6px', cursor: 'pointer' }}>
                        <RotateCcw size={11} /> Retry
                    </button>
                )}
            </div>
        </div>
    );
};

const MessageBubble = ({ msg, idx, liveToolOutput, toolStatuses, toolTimings, onDelete, onEdit, onRewind, onToolAction, onOpenFile, onRetry, chatId, provider, onApproveAll, pendingCount, ttsEnabled = true }) => {
    const [editing, setEditing] = useState(false);
    const [editText, setEditText] = useState(msg.content);
    const [showRunMenuId, setShowRunMenuId] = useState(null);
    const [tick, setTick] = useState(Date.now());

    const isUser = msg.role === 'user';
    const isSystem = msg.role === 'system';
    const toolCalls = getMsgToolCalls(msg);
    const msgTime = formatMsgTime(msg.timestamp || msg.createdAt);

    // Live tick only while a tool is actively executing (not while waiting for Approve)
    useEffect(() => {
        const running = toolCalls.some((t) => {
            const st = String(toolStatuses?.[t.id] || t.status || '').toLowerCase();
            if (st === 'running') return true;
            // Awaiting user approval — timer is frozen (durationMs / endedAt already stamped)
            if (msg.pendingApproval && !t.userAction && t.result === undefined) return false;
            const timing = toolTimings?.[t.id] || toolTimings?.[t.pendingWriteId];
            return !!(timing?.startedAt && !timing?.endedAt && t.result === undefined && st === 'running');
        });
        if (!running) return undefined;
        const id = setInterval(() => setTick(Date.now()), 200);
        return () => clearInterval(id);
    }, [toolCalls, toolStatuses, toolTimings, msg.pendingApproval]);

    const handleSaveEdit = () => {
        onEdit(idx, editText);
        setEditing(false);
    };

    const parsed = parseContent(msg.content);

    return (
        <div
            style={{ display: 'flex', gap: '12px', flexDirection: isUser ? 'row-reverse' : 'row', position: 'relative', marginBottom: 18, width: '100%', maxWidth: '100%' }}
            className="msg-row"
        >
            <div style={{
                width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                background: isUser ? 'var(--text-primary)' : (isSystem ? 'var(--warning)' : 'var(--bg-tertiary)'),
                display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
                {isUser ? <User size={14} color="var(--bg-primary)" /> : (isSystem ? <Wrench size={14} color="var(--bg-primary)" /> : <Cpu size={14} />)}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: isUser ? 'flex-end' : 'flex-start', maxWidth: '85%', minWidth: 0, gap: '4px' }}>
                <div
                    className={!isUser && !isSystem ? 'msg-content-bubble' : undefined}
                    style={{
                        color: 'var(--text-primary)',
                        padding: isUser ? '10px 14px' : '4px 0',
                        background: isUser ? 'var(--bg-tertiary)' : 'transparent',
                        borderRadius: 'var(--radius-md)', fontSize: '14px',
                        lineHeight: '1.6', wordBreak: 'break-word',
                        display: 'flex', flexDirection: 'column', gap: '6px',
                        position: 'relative'
                    }}
                >

                {/* Sent time + total response time */}
                {(msgTime || msg.responseTime) && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>
                        {msgTime && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }} title="Message time">
                                <Clock size={10} /> {msgTime}
                            </span>
                        )}
                        {msg.responseTime && (
                            <span title="Total AI response time">· {msg.responseTime}s total</span>
                        )}
                    </div>
                )}

                {/* Attached files (user messages) */}
                {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: 4 }}>
                        {msg.attachments.map((a, i) => (
                            a.isImage && a.dataUrl ? (
                                <img
                                    key={i}
                                    src={a.dataUrl}
                                    alt={a.name}
                                    title={a.name}
                                    style={{ maxWidth: '180px', maxHeight: '180px', borderRadius: 8, border: '1px solid var(--border-color)', objectFit: 'cover' }}
                                />
                            ) : (
                                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '6px 10px', maxWidth: '220px' }}>
                                    <FileText size={14} style={{ flexShrink: 0, color: 'var(--text-secondary)' }} />
                                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={a.name}>{a.name}</span>
                                </div>
                            )
                        ))}
                    </div>
                )}



                {/* Tool calls expandable — in AI emission order */}
                {toolCalls.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '8px' }}>
                        {toolCalls.map((t, i) => {
                            const func = t?.function || {};
                            let args = {};
                            try { 
                                const parsedArgs = typeof func.arguments === 'string' ? JSON.parse(func.arguments) : func.arguments; 
                                if (parsedArgs) args = parsedArgs;
                            } catch(e) {}
                            
                            let title = func.name || 'unknown_tool';
                            let details = '';
                            let isTerminal = false;
                            let isBackground = false;
                            const pendingTool = !!(msg.pendingApproval && !t.userAction && t.result === undefined);
                            const rejectedTool = t.userAction === 'rejected';

                            const isFileWriteTool = FILE_WRITE_TOOLS.includes(func.name || title);
                            const isReadTool = ['read_file', 'read', 'readFile', 'cat', 'grep', 'search_replace', 'list_dir', 'list_files', 'glob', 'Glob', 'Read', 'Grep'].includes(func.name);
                            if (isFileWriteTool) {
                                title = getToolActionTitle(func.name, args, { pending: pendingTool || (msg.pendingApproval && t.userAction !== 'approved'), rejected: rejectedTool });
                                
                                if (t.diff && Array.isArray(t.diff)) {
                                    details = t.diff;
                                } else if (func.name === 'replace_file_content' || func.name === 'multi_replace_file_content') {
                                    details = [];
                                    let target = args.TargetContent;
                                    let replacement = args.ReplacementContent;
                                    if (args.ReplacementChunks && Array.isArray(args.ReplacementChunks) && args.ReplacementChunks.length > 0) {
                                        target = args.ReplacementChunks[0].TargetContent || target;
                                        replacement = args.ReplacementChunks[0].ReplacementContent || replacement;
                                    }
                                    if (target) details.push({ value: target, removed: true });
                                    if (replacement) details.push({ value: replacement, added: true });
                                    if (details.length === 0) details = 'Preparing edit...';
                                } else {
                                    details = [{ value: args.CodeContent || args.content || '', added: true }];
                                }
                                
                            } else if (title === 'run_terminal_command' || title === 'run_command') {
                                isBackground = !!args.is_background;
                                args.command = args.command || args.CommandLine;
                                title = getToolActionTitle(func.name, args, { pending: pendingTool, rejected: rejectedTool, isBackground });
                                const liveOut = liveToolOutput?.[t.id];
                                // Output only — command is rendered once in the terminal body
                                details = pendingTool ? '' : (liveOut || t.result || '');
                                isTerminal = true;
                            } else if (title === 'manage_running_tasks' || title === 'manage_background_tasks' || title === 'manage_task') {
                                title = getToolActionTitle(func.name, args, { pending: pendingTool, rejected: rejectedTool });
                                details = pendingTool ? '' : (t.result || 'No output.');
                            } else if (title === 'create_folder') {
                                args.command = `mkdir "${args.path}"`;
                                title = getToolActionTitle(func.name, args, { pending: pendingTool, rejected: rejectedTool });
                                details = pendingTool ? '' : (t.result || 'Folder created.');
                                isTerminal = true;
                            } else if (title === 'delete_file') {
                                args.command = `rm -rf "${args.path}"`;
                                title = getToolActionTitle(func.name, args, { pending: pendingTool, rejected: rejectedTool });
                                details = pendingTool ? '' : (t.result || 'File deleted.');
                                isTerminal = true;
                            } else if (title === 'list_files') {
                                args.command = `ls -la "${args.path || '.'}"`;
                                title = getToolActionTitle(func.name, args, { pending: pendingTool, rejected: rejectedTool });
                                details = pendingTool ? '' : (t.result || 'No output.');
                                isTerminal = true;
                            } else if (title === 'move_file') {
                                args.command = `mv "${args.source}" "${args.destination}"`;
                                title = getToolActionTitle(func.name, args, { pending: pendingTool, rejected: rejectedTool });
                                details = pendingTool ? '' : (t.result || 'File moved.');
                                isTerminal = true;
                            } else if (isReadTool || ['shell', 'Bash', 'Shell', 'bash'].includes(func.name)) {
                                const pathHint = args.path || args.TargetFile || args.file || args.pattern || '';
                                const isShellLike = ['shell', 'Bash', 'Shell', 'bash'].includes(func.name) || !!(args.command || args.cmd);
                                if (isShellLike) {
                                    args.command = args.command || args.cmd;
                                    title = getToolActionTitle(func.name || 'shell', args, { pending: pendingTool, rejected: rejectedTool });
                                    details = pendingTool ? '' : (t.result != null
                                        ? (typeof t.result === 'string' ? t.result : JSON.stringify(t.result, null, 2))
                                        : '');
                                    isTerminal = true;
                                } else {
                                    title = `Read${pathHint ? `: ${String(pathHint).split(/[/\\]/).pop()}` : ''}`;
                                    details = t.result != null
                                        ? (typeof t.result === 'string' ? t.result : JSON.stringify(t.result, null, 2))
                                        : JSON.stringify(args, null, 2);
                                }
                            } else {
                                title = getToolActionTitle(func.name || title, args, { pending: pendingTool, rejected: rejectedTool });
                                details = t.result != null
                                    ? (typeof t.result === 'string' ? t.result : JSON.stringify(t.result, null, 2))
                                    : JSON.stringify(args, null, 2);
                            }
                            
                            // Safety check for details rendering
                            if (details && typeof details === 'object' && !Array.isArray(details)) {
                                try { details = JSON.stringify(details, null, 2); } catch(e) { details = 'Object'; }
                            }

                            const toolStatus = toolStatuses?.[t.id] || t.status;
                            const isCompleted = toolStatus === 'completed' || t.result !== undefined;
                            const isRunning = (toolStatus === 'running' || (liveToolOutput?.[t.id] && toolStatus !== 'completed')) && t.result === undefined;

                            // Design-matched approval cards (one at a time)
                            if (msg.pendingApproval && !t.userAction && t.result === undefined) {
                                const pendingIndexes = toolCalls
                                    .map((tc, ti) => (!tc.userAction && tc.result === undefined ? ti : -1))
                                    .filter(ti => ti >= 0);
                                const queuePos = pendingIndexes.indexOf(i);
                                const queueLabel = pendingIndexes.length > 1
                                    ? `${queuePos + 1}/${pendingIndexes.length}`
                                    : '';
                                if (queuePos > 0) {
                                    return (
                                        <div key={i} style={{
                                            padding: '8px 12px', fontSize: 11, color: '#71717a',
                                            border: '1px dashed rgba(255,255,255,0.1)', borderRadius: 8,
                                        }}>
                                            Queued ({queuePos + 1}/{pendingIndexes.length}): {title}
                                        </div>
                                    );
                                }
                                if (isFileWriteTool) {
                                    const dur = getToolDurationLabel(t, toolTimings, tick);
                                    return (
                                        <PendingFileWriteCard
                                            key={i}
                                            pendingId={t.pendingWriteId || t.id}
                                            filePath={args.TargetFile || args.path || 'file'}
                                            initialContent={args.content ?? args.fileText ?? args.CodeContent ?? ''}
                                            originalContent={t.originalContent || ''}
                                            diffParts={Array.isArray(t.diff) ? t.diff : null}
                                            chatId={chatId}
                                            queueLabel={queueLabel}
                                            durationLabel={dur ? `⏱ ${dur}` : ''}
                                            onApproved={(finalContent) => onToolAction(idx, i, 'approved', { finalContent, alreadyCommitted: true })}
                                            onRejected={() => onToolAction(idx, i, 'rejected', { alreadyCommitted: true })}
                                            onApproveAll={onApproveAll}
                                            showApproveAll={pendingCount > 1}
                                        />
                                    );
                                }
                                if (isTerminal || SYSTEM_RUN_TOOLS.includes(func.name)) {
                                    const cmd = args.command || args.CommandLine || args.cmd || '';
                                    const dur = getToolDurationLabel(t, toolTimings, tick);
                                    return (
                                        <PendingCommandCard
                                            key={i}
                                            command={cmd}
                                            title={title}
                                            queueLabel={queueLabel}
                                            liveOutput={liveToolOutput?.[t.id] || ''}
                                            durationLabel={dur ? (isRunning || !t.result ? `⏱ ${dur}` : dur) : ''}
                                            onApproved={() => onToolAction(idx, i, 'approved')}
                                            onRejected={() => onToolAction(idx, i, 'rejected')}
                                            onRunManually={(command, shell) => {
                                                if (shell) {
                                                    window.dispatchEvent(new CustomEvent('open-terminal-shell', { detail: { shell } }));
                                                    setTimeout(() => window.dispatchEvent(new CustomEvent('send-terminal-command', { detail: { command } })), 150);
                                                } else {
                                                    window.dispatchEvent(new CustomEvent('open-terminal'));
                                                    setTimeout(() => window.dispatchEvent(new CustomEvent('send-terminal-command', { detail: { command } })), 100);
                                                }
                                            }}
                                            onExpandTerminal={() => openTerminalForTool(t.id)}
                                        />
                                    );
                                }
                            }

                            const termCmd = args.command || args.CommandLine || args.cmd || '';
                            const termMono = 'var(--font-mono, "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace)';

                            const durationLabel = getToolDurationLabel(t, toolTimings, tick);
                            return (
                                <details open={msg.pendingApproval || isRunning || !!liveToolOutput?.[t.id]} key={i} style={{ borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)', background: 'linear-gradient(180deg, #16161a 0%, #0e0e11 100%)', overflow: 'hidden', boxShadow: '0 8px 22px rgba(0,0,0,0.28)', marginBottom: 2 }}>
                                    <summary style={{ padding: '8px 12px', fontSize: 11.5, color: (t.userAction === 'rejected' ? '#f87171' : '#fbbf24'), fontWeight: 650, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', outline: 'none', letterSpacing: 0.1, background: 'rgba(251, 191, 36, 0.05)' }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                                            {isRunning && <Loader size={11} style={{ animation: 'spin 1.5s linear infinite', flexShrink: 0 }} />}
                                            <Terminal size={12} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
                                        </span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 10, flexShrink: 0 }}>
                                            {durationLabel && (
                                                <span style={{ color: '#a1a1aa', fontFamily: 'var(--font-mono, ui-monospace, monospace)' }}>
                                                    {isRunning ? '⏱ ' : ''}{durationLabel}
                                                </span>
                                            )}
                                            {isCompleted && <span style={{ color: '#4ade80' }}><Check size={11} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Done</span>}
                                            {t.userAction === 'approved' && !isCompleted && <span style={{ color: '#4ade80' }}><Check size={11} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Approved</span>}
                                            {t.userAction === 'rejected' && <span style={{ color: '#f87171' }}><X size={11} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Rejected</span>}
                                        </span>
                                    </summary>
                                    {isTerminal ? (
                                        isBackground ? (
                                            <div style={{ padding: '14px 16px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 10, fontFamily: termMono }}>
                                                {termCmd && (
                                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#fafafa', wordBreak: 'break-word' }}>
                                                        <span style={{ color: '#4ade80', fontWeight: 800 }}>$ </span>{termCmd}
                                                    </div>
                                                )}
                                                <div style={{ fontSize: 12.5, fontWeight: 500, color: '#d4d4d8', whiteSpace: 'pre-wrap' }}>
                                                    {typeof details === 'string' ? formatTerminalToolDetails(details) : details}
                                                </div>
                                            </div>
                                        ) : (
                                            <div style={{ padding: 0, background: '#0a0a0c' }}>
                                                <div style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.035)', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <div style={{ display: 'flex', gap: 5 }}>
                                                        <div style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef4444' }} />
                                                        <div style={{ width: 9, height: 9, borderRadius: '50%', background: '#eab308' }} />
                                                        <div style={{ width: 9, height: 9, borderRadius: '50%', background: '#22c55e' }} />
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                        {isRunning && !isCompleted && !msg.pendingApproval && (
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    const agentId = String(t.id || '').startsWith('agent-') ? t.id : `agent-${t.id}`;
                                                                    fetch(`http://localhost:3001/api/chat/stop-tool`, {
                                                                        method: 'POST',
                                                                        headers: { 'Content-Type': 'application/json' },
                                                                        body: JSON.stringify({ toolCallId: t.id })
                                                                    }).catch(() => {});
                                                                    fetch(`http://localhost:3001/api/tasks/${encodeURIComponent(agentId)}/kill`, {
                                                                        method: 'POST',
                                                                        headers: { 'Content-Type': 'application/json' },
                                                                        body: JSON.stringify({
                                                                            command: args.command || args.CommandLine || '',
                                                                        }),
                                                                    }).catch(() => {});
                                                                    fetch('http://localhost:3001/api/chat/stop', {
                                                                        method: 'POST',
                                                                        headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                                                                        body: JSON.stringify({ chatId }),
                                                                    }).catch(() => {});
                                                                }}
                                                                style={{ background: 'rgba(239, 68, 68, 0.2)', border: '1px solid #ef4444', color: '#f87171', padding: '2px 8px', borderRadius: 4, cursor: 'pointer', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}
                                                            >
                                                                <Square size={10} fill="currentColor" />
                                                                Stop
                                                            </button>
                                                        )}
                                                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    window.dispatchEvent(new CustomEvent('open-terminal'));
                                                                    setTimeout(() => {
                                                                        window.dispatchEvent(new CustomEvent('send-terminal-command', { detail: { command: args.command } }));
                                                                    }, 100);
                                                                }}
                                                                title="Run manually in terminal"
                                                                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', color: '#d4d4d8', padding: '2px 8px', borderRadius: '4px 0 0 4px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 650 }}
                                                            >
                                                                Run Manually
                                                            </button>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setShowRunMenuId(showRunMenuId === i ? null : i);
                                                                }}
                                                                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.15)', borderLeft: 'none', color: '#d4d4d8', padding: '2px 4px', borderRadius: '0 4px 4px 0', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                                            >
                                                                <ChevronDown size={10} />
                                                            </button>
                                                            {showRunMenuId === i && (
                                                                <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: 4, background: '#18181b', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 6, zIndex: 1000, display: 'flex', flexDirection: 'column', minWidth: 100, boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>
                                                                    {['powershell', 'cmd', 'wsl', 'bash'].map(s => (
                                                                        <button key={s} onClick={(e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('open-terminal-shell', { detail: { shell: s } })); setTimeout(() => window.dispatchEvent(new CustomEvent('send-terminal-command', { detail: { command: args.command }})), 150); setShowRunMenuId(null); }} style={{ padding: '6px 10px', textAlign: 'left', fontSize: 10, fontWeight: 600, color: '#d4d4d8', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.06)', cursor: 'pointer', textTransform: 'capitalize' }}>
                                                                            {s}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                        <span 
                                                            onClick={(e) => { e.stopPropagation(); openTerminalForTool(t.id); }}
                                                            style={{ fontSize: 10, fontWeight: 700, color: '#a1a1aa', fontFamily: termMono, textTransform: 'uppercase', letterSpacing: 0.5, cursor: 'pointer' }}
                                                            title="Open live terminal output"
                                                        >
                                                            {isRunning ? 'Live ↗' : 'Terminal ↗'}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div 
                                                    onClick={() => openTerminalForTool(t.id)}
                                                    style={{ padding: '14px 16px', maxHeight: 300, overflowY: 'auto', overflowX: 'auto', fontSize: 13, color: '#f4f4f5', fontFamily: termMono, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', cursor: 'pointer' }}
                                                    title="Click to open live terminal"
                                                >
                                                    {termCmd && (
                                                        <div style={{ marginBottom: 12, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                                                            <div style={{ fontWeight: 700, color: '#fafafa', wordBreak: 'break-word' }}>
                                                                <span style={{ color: '#4ade80', fontWeight: 800 }}>$ </span>
                                                                {termCmd}
                                                            </div>
                                                            {isRunning && <span style={{ fontSize: 10, fontWeight: 700, color: '#4ade80', flexShrink: 0 }}>● live</span>}
                                                        </div>
                                                    )}
                                                    <div style={{ fontWeight: 500, color: '#d4d4d8', fontSize: 12.5 }}>
                                                        {(() => {
                                                            const liveText = (liveToolOutput && typeof liveToolOutput[t.id] === 'string') ? liveToolOutput[t.id] : details;
                                                            return formatTerminalToolDetails(liveText) || (isRunning ? '' : 'No output.');
                                                        })()}
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    ) : (
                                        <div style={{ padding: '8px 10px', background: 'var(--bg-primary)', fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: '300px', overflowY: 'auto' }}>
                                            {Array.isArray(details) ? (
                                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                    {details.map((part, dIdx) => {
                                                        if (!part || typeof part.value !== 'string') return <span key={dIdx}>{JSON.stringify(part)}</span>;
                                                        const lines = part.value.split('\n');
                                                        if (lines[lines.length-1] === '') lines.pop();
                                                        return lines.map((line, lIdx) => (
                                                            <div key={`${dIdx}-${lIdx}`} style={{ 
                                                                backgroundColor: part.added ? 'rgba(39, 201, 63, 0.15)' : part.removed ? 'rgba(239, 68, 68, 0.15)' : 'transparent',
                                                                color: part.added ? 'var(--success)' : part.removed ? 'var(--danger)' : 'var(--text-secondary)',
                                                                padding: '0 4px',
                                                                display: 'flex'
                                                            }}>
                                                                <span style={{ userSelect: 'none', width: '20px', opacity: 0.5 }}>{part.added ? '+' : part.removed ? '-' : ' '}</span>
                                                                <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{line}</span>
                                                            </div>
                                                        ));
                                                    })}
                                                </div>
                                            ) : details}
                                        </div>
                                    )}
                                </details>
                            );
                        })}

                    </div>
                )}
                
                {/* Cursor-style plan / todo checklist synthesised from the agent's steps (placed at the bottom before summary) */}
                {toolCalls.length >= 1 && (
                    <PlanChecklist
                        toolCalls={toolCalls}
                        pendingApproval={msg.pendingApproval}
                        toolStatuses={toolStatuses}
                    />
                )}
                {parsed.thinking && (
                    <details style={{ borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', overflow: 'hidden', background: 'var(--bg-tertiary)', marginBottom: '8px' }}>
                        <summary style={{ padding: '6px 10px', fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', outline: 'none' }}>
                            🧠 Thought Process
                        </summary>
                        <div style={{ padding: '8px 10px', background: 'var(--bg-primary)', fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                            {parsed.thinking}
                        </div>
                    </details>
                )}

                {/* Message content or edit mode */}
                {editing ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <textarea
                            dir="auto"
                            value={editText}
                            onChange={e => setEditText(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSaveEdit();
                                }
                            }}
                            style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', padding: '8px', borderRadius: 'var(--radius-sm)', fontSize: '13px', resize: 'vertical', minHeight: '50px', outline: 'none', fontFamily: 'var(--font-sans)' }}
                        />
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                            <button onClick={() => setEditing(false)} style={{ padding: '4px 10px', fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}><X size={12} /> Cancel</button>
                            <button onClick={handleSaveEdit} style={{ padding: '4px 10px', fontSize: '11px', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '4px' }}><Check size={12} /> Save</button>
                        </div>
                    </div>
                ) : (
                    (msg.isError || msg.errorInfo) ? (
                        (() => {
                            // Check if there's real AI content beyond just the error message
                            const rawContent = parsed.actualContent || '';
                            const errorTitle = msg.errorInfo?.title || '';
                            const isOnlyError = !rawContent || rawContent.startsWith('### ⚠️') || rawContent.toLowerCase().startsWith(errorTitle.toLowerCase());
                            if (isOnlyError) {
                                return <ErrorCard info={msg.errorInfo} fallbackText={rawContent} onRetry={onRetry ? () => onRetry(idx) : null} provider={provider} />;
                            }
                            // Has real content + error: show content first, error card below
                            const contentBeforeError = rawContent.split('### ⚠️')[0].trim();
                            return (
                                <>
                                    <div className="markdown-body" dir="auto">
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{contentBeforeError}</ReactMarkdown>
                                    </div>
                                    <div style={{ marginTop: '12px' }}>
                                        <ErrorCard info={msg.errorInfo} fallbackText={''} onRetry={onRetry ? () => onRetry(idx) : null} provider={provider} />
                                    </div>
                                </>
                            );
                        })()
                    ) : isUser || isSystem ? (
                        <div dir="auto" style={{ whiteSpace: 'pre-wrap' }}>{parsed.actualContent}</div>
                    ) : (
                        <div className="markdown-body" dir="auto">
                            <ReactMarkdown 
                                remarkPlugins={[remarkGfm]}
                                components={{
                                    pre({node, children}) {
                                        return <>{children}</>;
                                    },
                                    img({node, src, alt, ...props}) {
                                        if (src && src.includes('tradingview.com/widgetembed')) {
                                            return (
                                                <div className="deus-chart-embed" style={DEUS_CHART_WRAPPER_STYLE}>
                                                    <iframe src={src} className="deus-chart-frame" style={DEUS_CHART_IFRAME_STYLE} title={alt || 'TradingView Chart'} />
                                                </div>
                                            );
                                        }
                                        if (!src || src.trim() === '' || src === window.location.href) return null;
                                        return <img src={src} alt={alt} {...props} style={{ maxWidth: '100%', borderRadius: 'var(--radius-sm)', margin:'10px 0' }} onError={(e) => e.target.style.display = 'none'} />;
                                    },
                                    code({node, inline, className, children, ...props}) {
                                        const text = String(children).replace(/\n$/, '');
                                        const match = /language-(\w+)/.exec(className || '');
                                        const lang = match ? match[1] : '';
                                        const tradingConfig = tryParseTradingChartConfig(text);
                                        if (tradingConfig) {
                                            return renderTradingChartEmbed(tradingConfig);
                                        }
                                        const isBlock = !inline && (lang || text.includes('\n') || text.length > 120);
                                        if (!isBlock) {
                                            return <code style={{ background: 'var(--bg-tertiary)', padding: '2px 4px', borderRadius: '4px', fontSize: '12px', fontFamily: 'var(--font-mono)' }} {...props}>{children}</code>;
                                        }
                                        return (
                                            <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', margin: '12px 0', border: '1px solid var(--border-color)', background: 'var(--bg-tertiary)', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}>
                                                <div style={{ padding: '8px 12px', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <div style={{ display: 'flex', gap: '6px' }}>
                                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--danger)' }} />
                                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--warning)' }} />
                                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--success)' }} />
                                                    </div>
                                                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{lang || 'code'}</span>
                                                </div>
                                                <div style={{ padding: '12px', overflowX: 'auto', fontSize: '13px', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', lineHeight: 1.5, whiteSpace: 'pre' }}>
                                                    {children}
                                                </div>
                                            </div>
                                        );
                                    }
                                }}
                            >
                                {parsed.actualContent}
                            </ReactMarkdown>
                        </div>
                    )
                )}

                {/* Read-aloud controls under the AI response */}
                {!isUser && !isSystem && ttsEnabled && parsed.actualContent && parsed.actualContent.trim() && (
                    <TtsControls text={parsed.actualContent} />
                )}
                </div>

                {/* Hover action bar */}
                <ActionBar
                    isUser={isUser}
                    content={msg.content}
                    ttsEnabled={ttsEnabled}
                    onDelete={() => onDelete(idx)}
                    onEdit={isUser ? () => { setEditing(true); setEditText(msg.content); } : null}
                    onRewind={() => onRewind(idx)}
                />
            </div>
        </div>
    );
};

const ChatPanel = ({ chatId, onChatCreated, onOpenFile, activeFile, openFiles }) => {
    const [messages, setMessages] = useState([]);
    const [pendingImages, setPendingImages] = useState([]);
    const pendingImagesRef = useRef(pendingImages);
    useEffect(() => { pendingImagesRef.current = pendingImages; }, [pendingImages]);

    useEffect(() => {
        // Initialize the animated matrix ASCII background if available
        if (window.deusInitAsciiBackgrounds) {
            window.deusInitAsciiBackgrounds(true);
        }
    }, []);

    useEffect(() => {
        if (messages.length > 0 && window.deusResumeCompactAsciiBackground) {
            window.deusResumeCompactAsciiBackground();
        }
    }, [messages.length]);

    const [input, setInput] = useState('');
    const [attachments, setAttachments] = useState([]);
    const fileInputRef = useRef(null);
    // TTS is always available; the per-message "Read aloud" control under each AI response toggles playback.
    const ttsEnabled = true;
    const [ideaLoading, setIdeaLoading] = useState(false);
    const [loading, setLoading] = useState(false);
    const [messageQueue, setMessageQueue] = useState([]);
    const [role, setRole] = useState('Coder');
    const [model, setModel] = useState('llama3');
    const [enableTools, setEnableTools] = useState(true);
    const [autoApprove, setAutoApprove] = useState(false);
    const [autoApproveFiles, setAutoApproveFiles] = useState(() => {
        try { return safeStorage.getItem('deus_auto_approve_files') === '1'; } catch (_) { return false; }
    });
    const [showToolConfig, setShowToolConfig] = useState(false);
    const [allowedTools, setAllowedTools] = useState(['read_file', 'write_file', 'create_folder', 'move_file', 'run_terminal_command', 'list_files', 'delete_file']);
    const [systemAccess, setSystemAccess] = useState(false);
    const [showRoleMenu, setShowRoleMenu] = useState(false);
    const [showModelMenu, setShowModelMenu] = useState(false);
    
    const promptIdeas = [
        "Build a Python script that organizes files in a directory by extension",
        "Create a React Pomodoro timer application with customizable intervals",
        "Write a shell script to automate backing up a PostgreSQL database",
        "Develop a Chrome extension that summarizes long articles using AI",
        "Build a real-time chat application using Node.js, Socket.io, and React",
        "Create a CLI tool in Go to fetch and display the local weather forecast",
        "Write a script that monitors a website for changes and sends an email alert",
        "Develop a markdown to HTML converter tool in Python",
        "Create a personal finance dashboard app with React and Chart.js",
        "Build an AI-powered code reviewer using the OpenAI API"
    ];
    const [showShellMenu, setShowShellMenu] = useState(false);
    const [showAdvancedMenu, setShowAdvancedMenu] = useState(false);
    const [terminalShell, setTerminalShell] = useState(() => safeStorage.getItem(TERMINAL_SHELL_STORAGE_KEY) || 'default');
    const [availableModels, setAvailableModels] = useState([]);
    const [provider, setProvider] = useState('ollama');
    const [availableRoles, setAvailableRoles] = useState(['Planner', 'Coder', 'Reviewer']);
    const [elapsed, setElapsed] = useState(0);
    const [liveToolOutput, setLiveToolOutput] = useState({});
    const [toolStatuses, setToolStatuses] = useState({});
    const [cursorPendingWrites, setCursorPendingWrites] = useState([]);
    const [toolTimings, setToolTimings] = useState({});
    const messagesEndRef = useRef(null);
    const messagesRef = useRef([]);
    const timerRef = useRef(null);
    const toolTimingsRef = useRef({});
    const abortControllerRef = useRef(null);
    const generationChatIdRef = useRef(null);
    const isTimeoutAbortRef = useRef(false);
    const userStoppedRef = useRef(false);
    const chatIdRef = useRef(chatId);
    const autoApproveFilesRef = useRef(autoApproveFiles);
    const cursorPendingWritesRef = useRef(cursorPendingWrites);
    const STREAM_TIMEOUT_MS = 5 * 60 * 1000;

    useEffect(() => { chatIdRef.current = chatId; }, [chatId]);
    useEffect(() => { autoApproveFilesRef.current = autoApproveFiles; }, [autoApproveFiles]);
    useEffect(() => { cursorPendingWritesRef.current = cursorPendingWrites; }, [cursorPendingWrites]);
    useEffect(() => { messagesRef.current = messages; }, [messages]);
    useEffect(() => { toolTimingsRef.current = toolTimings; }, [toolTimings]);

    useEffect(() => {
        const onChartLive = (ev) => {
            if (!ev.data || ev.data.type !== 'deus-chart-live') return;
            document.querySelectorAll('iframe.deus-chart-frame').forEach((iframe) => {
                try {
                    if (iframe.contentWindow !== ev.source) return;
                    const bubble = iframe.closest('.chat-message.ai, .msg-content-bubble');
                    if (bubble) bubble.classList.toggle('deus-chart-live', !!ev.data.live);
                } catch (_) { /* ignore */ }
            });
        };
        window.addEventListener('message', onChartLive);
        return () => window.removeEventListener('message', onChartLive);
    }, []);

    const markToolTiming = (toolId, phase) => {
        if (!toolId) return;
        const id = String(toolId);
        setToolTimings((prev) => {
            const cur = prev[id] || {};
            if (phase === 'start') {
                if (cur.startedAt && !cur.endedAt) return prev;
                return { ...prev, [id]: { startedAt: Date.now(), endedAt: undefined } };
            }
            if (phase === 'end') {
                if (cur.endedAt) return prev; // already frozen (e.g. awaiting Approve)
                const startedAt = cur.startedAt || Date.now();
                return { ...prev, [id]: { startedAt, endedAt: Date.now() } };
            }
            return prev;
        });
    };

    // Center-editor Save while pending → update staged content (not final disk)
    useEffect(() => {
        const onSyncPending = (e) => {
            const path = e.detail?.path;
            const content = e.detail?.content;
            if (!path || content == null) return;
            const norm = String(path).replace(/\\/g, '/');
            const match = cursorPendingWritesRef.current.find((pw) => {
                const p = String(pw.path || pw.targetPath || '').replace(/\\/g, '/');
                return p === norm || p.endsWith('/' + norm) || norm.endsWith('/' + p) || p.split('/').pop() === norm.split('/').pop();
            });
            if (!match?.id) return;
            fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(match.id)}/content`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-chat-id': chatIdRef.current || '' },
                body: JSON.stringify({ content }),
            }).catch(() => {});
            setCursorPendingWrites(prev => prev.map(pw => (
                pw.id === match.id ? { ...pw, content } : pw
            )));
        };
        window.addEventListener('sync-pending-file-content', onSyncPending);
        return () => window.removeEventListener('sync-pending-file-content', onSyncPending);
    }, []);

    useEffect(() => {
        const ws = createManagedSocket('ws://localhost:3001/api/task-events');
        ws.onmessage = (e) => {
            try {
                const data = JSON.parse(e.data);
                if (data.type === 'tool-output' && data.payload.toolCallId) {
                    markToolTiming(data.payload.toolCallId, 'start');
                    setLiveToolOutput(prev => ({
                        ...prev,
                        [data.payload.toolCallId]: (prev[data.payload.toolCallId] || '') + data.payload.output
                    }));
                    setToolStatuses(prev => ({ ...prev, [data.payload.toolCallId]: 'running' }));
                } else if (data.type === 'tool-started' && data.payload.toolCallId) {
                    markToolTiming(data.payload.toolCallId, 'start');
                    setLiveToolOutput(prev => ({
                        ...prev,
                        [data.payload.toolCallId]: ''
                    }));
                    setToolStatuses(prev => ({ ...prev, [data.payload.toolCallId]: 'running' }));
                    // Do not auto-open the bottom terminal — user opens it via the Terminal button
                } else if (data.type === 'tool-stopped' && data.payload.toolCallId) {
                    markToolTiming(data.payload.toolCallId, 'end');
                    setToolStatuses(prev => ({ ...prev, [data.payload.toolCallId]: 'completed' }));
                } else if (data.type === 'pending-write' && data.payload) {
                    const pw = data.payload;
                    const activeChat = chatIdRef.current;
                    if (pw.chatId && activeChat && String(pw.chatId) !== String(activeChat)) return;
                    // User already chose "מאשר תמיד" — commit without showing the card
                    if (autoApproveFilesRef.current && pw.id) {
                        fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pw.id)}/approve`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'x-chat-id': activeChat || '' },
                            body: JSON.stringify({ content: pw.content ?? '' }),
                        }).then(() => {
                            window.dispatchEvent(new CustomEvent('workspace-changed'));
                        }).catch(() => {});
                        return;
                    }
                    if (pw.path && !pw.deleteRequested) {
                        // Only focus the first pending file — others open as background tabs (prevents Monaco crash under load)
                        const focusEditor = cursorPendingWritesRef.current.length === 0;
                        const content = pw.content || '';
                        // Cap preview payload size to avoid UI freezes on huge files
                        const MAX_UI = 400 * 1024;
                        const previewContent = content.length > MAX_UI
                            ? content.slice(0, MAX_UI) + `\n\n/* …preview truncated for UI (${content.length} bytes)… */`
                            : content;
                        window.dispatchEvent(new CustomEvent('preview-streaming-file', {
                            detail: {
                                path: pw.path,
                                content: previewContent,
                                // New file → empty baseline (all green in DiffEditor)
                                originalContent: pw.existed ? (pw.originalContent ?? '') : '',
                                pending: true,
                                pendingId: pw.id,
                                focus: focusEditor,
                                existed: !!pw.existed,
                                isNewFile: !pw.existed,
                            },
                        }));
                    }
                    markToolTiming(pw.id, 'start');
                    setCursorPendingWrites(prev => {
                        const idx = prev.findIndex(x => x.id === pw.id);
                        if (idx >= 0) {
                            const next = [...prev];
                            next[idx] = { ...next[idx], ...pw };
                            return next;
                        }
                        // Cap queued pending cards to avoid state explosion
                        const next = [...prev, pw];
                        return next.length > 20 ? next.slice(-20) : next;
                    });
                    // Debounced explorer refresh (many files at once)
                    clearTimeout(window.__deusPendingTreeTimer);
                    window.__deusPendingTreeTimer = setTimeout(() => {
                        window.dispatchEvent(new CustomEvent('pending-files-changed', {
                            detail: { id: pw.id, path: pw.path, pending: true },
                        }));
                    }, 120);
                    // Attach into the latest assistant message so the card appears in chat order
                    setMessages((prev) => {
                        const next = [...prev];
                        let targetIdx = -1;
                        for (let i = next.length - 1; i >= 0; i--) {
                            if (next[i]?.role === 'assistant') { targetIdx = i; break; }
                        }
                        if (targetIdx < 0) {
                            next.push({
                                role: 'assistant',
                                content: '',
                                toolCalls: [],
                                pendingApproval: true,
                            });
                            targetIdx = next.length - 1;
                        }
                        const msg = { ...next[targetIdx] };
                        const toolName = pw.deleteRequested ? 'delete' : (pw.existed ? 'edit' : 'write');
                        let calls = [...getMsgToolCalls(msg)];
                        // Prefer merging into an existing write/edit for the same path (streamed tool id ≠ pending id)
                        const pathKey = String(pw.path || '').replace(/\\/g, '/').toLowerCase();
                        let ci = calls.findIndex(t => String(t.pendingWriteId || t.id) === String(pw.id));
                        if (ci < 0 && pathKey) {
                            ci = calls.findIndex((t) => {
                                if (!FILE_WRITE_TOOLS.includes(t.function?.name)) return false;
                                const p = String(getFileToolPath(t) || '').replace(/\\/g, '/').toLowerCase();
                                return p && p === pathKey && t.result === undefined && !t.userAction;
                            });
                        }
                        const argsJson = JSON.stringify({
                            path: pw.path,
                            content: pw.content ?? '',
                            fileText: pw.content ?? '',
                        });
                        if (ci >= 0) {
                            calls[ci] = {
                                ...calls[ci],
                                id: calls[ci].id || pw.id,
                                pendingWriteId: pw.id,
                                function: {
                                    name: calls[ci].function?.name || toolName,
                                    arguments: argsJson,
                                },
                                originalContent: pw.originalContent ?? calls[ci].originalContent ?? '',
                                result: undefined,
                                userAction: undefined,
                                status: 'pending',
                            };
                        } else {
                            calls = upsertToolCall(calls, {
                                id: pw.id,
                                pendingWriteId: pw.id,
                                function: { name: toolName, arguments: argsJson },
                                originalContent: pw.originalContent ?? '',
                                status: 'pending',
                            });
                            const last = calls[calls.length - 1];
                            if (last) {
                                last.pendingWriteId = pw.id;
                                last.result = undefined;
                                last.userAction = undefined;
                            }
                        }
                        msg.toolCalls = calls;
                        msg.tool_calls = calls;
                        msg.pendingApproval = true;
                        next[targetIdx] = msg;
                        return next;
                    });
                } else if (data.type === 'pending-write-resolved' && data.payload?.id) {
                    const resolvedId = data.payload.id;
                    const resolvedStatus = data.payload.status === 'rejected' ? 'rejected' : 'approved';
                    markToolTiming(resolvedId, 'end');
                    setCursorPendingWrites(prev => prev.filter(x => x.id !== resolvedId));
                    window.dispatchEvent(new CustomEvent('pending-files-changed', {
                        detail: {
                            id: resolvedId,
                            path: data.payload.path || data.payload.targetPath,
                            pending: false,
                            status: resolvedStatus,
                        },
                    }));
                    window.dispatchEvent(new CustomEvent('workspace-changed', {
                        detail: { event: resolvedStatus === 'approved' ? 'add' : 'unlink', path: data.payload.path || data.payload.targetPath },
                    }));
                    setMessages((prev) => prev.map((m) => {
                        const calls = getMsgToolCalls(m);
                        if (!calls.length) return m;
                        let changed = false;
                        const nextCalls = calls.map((t) => {
                            if (String(t.pendingWriteId || t.id) !== String(resolvedId)) return t;
                            if (t.result !== undefined && t.userAction) return t;
                            changed = true;
                            return {
                                ...t,
                                userAction: t.userAction || resolvedStatus,
                                result: t.result !== undefined
                                    ? t.result
                                    : (resolvedStatus === 'rejected'
                                        ? 'Error: User rejected the tool call.'
                                        : `File successfully written: ${data.payload.path || t.function?.name || 'file'}`),
                            };
                        });
                        if (!changed) return m;
                        const stillPending = nextCalls.some(t => !t.userAction && t.result === undefined);
                        return { ...m, toolCalls: nextCalls, tool_calls: nextCalls, pendingApproval: stillPending };
                    }));
                }
            } catch(e) {}
        };
        return () => ws.close();
    }, []);

    useEffect(() => {
        const storedProvider = localStorage.getItem('deus_ai_provider');
        const storedModel = localStorage.getItem('deus_ai_model');
        const resolvedProvider = !storedProvider || storedProvider === 'local' ? 'ollama' : storedProvider;
        setProvider(resolvedProvider);
        if (storedModel) setModel(storedModel);

        fetch('http://localhost:3001/api/config')
            .then(res => res.json())
            .then(data => {
                if (!storedModel && data.defaultModel) setModel(data.defaultModel);
                if (!storedProvider && data.provider) setProvider(data.provider === 'local' ? 'ollama' : data.provider);
                if (data.roles && Array.isArray(data.roles) && data.roles.length > 0) {
                    setAvailableRoles(data.roles.map(r => r.name));
                }
            })
            .catch(console.error);

        fetch('http://localhost:3001/api/ollama/models')
            .then(res => res.json())
            .then(data => {
                const models = Array.isArray(data) ? data : (data.models || []);
                setAvailableModels(models);
                const saved = localStorage.getItem('deus_ai_model');
                if (saved && models.some((m) => (m.name || m.model) === saved)) {
                    setModel(saved);
                } else if (!saved && models[0]?.name) {
                    setModel(models[0].name);
                }
            })
            .catch(console.error);

        if (chatId) {
            fetch('http://localhost:3001/api/chats')
                .then(res => res.json())
                .then(data => {
                    const chat = data.chats.find(c => c.id === chatId);
                    if (chat) setMessages(chat.messages || []);
                })
                .catch(console.error);
            fetch(`http://localhost:3001/api/pending-writes?chatId=${encodeURIComponent(chatId)}`)
                .then(res => res.json())
                .then(list => setCursorPendingWrites(Array.isArray(list) ? list : []))
                .catch(() => setCursorPendingWrites([]));
        } else {
            setMessages([]);
            setMessageQueue([]);
            setCursorPendingWrites([]);
        }
    }, [chatId]);

    useEffect(() => {
        const handleDebugEvent = (e) => {
            if (e?.detail?.text) {
                setInput(prev => prev ? `${prev}\n\n${e.detail.text}` : e.detail.text);
                setTimeout(() => {
                    const inputEl = document.querySelector('.chat-input-textarea, textarea');
                    if (inputEl) {
                        inputEl.focus();
                        inputEl.scrollTop = inputEl.scrollHeight;
                    }
                }, 100);
            }
        };
        window.addEventListener('send-debug-terminal', handleDebugEvent);
        return () => window.removeEventListener('send-debug-terminal', handleDebugEvent);
    }, []);

    const userScrolledUpRef = useRef(false);
    const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);

    const scrollToBottom = (force = false) => {
        if (force || !userScrolledUpRef.current) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    };
    useEffect(() => { scrollToBottom(); }, [messages, loading]);

    const handleMessagesScroll = (e) => {
        const el = e.target;
        if (!el) return;
        const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        userScrolledUpRef.current = !isNearBottom;
        setShowScrollBottomBtn(!isNearBottom);
    };
    
    const saveModelToConfig = async (newModel) => {
        try {
            await fetch('http://localhost:3001/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ defaultModel: newModel, provider: provider === 'ollama' ? 'ollama' : provider })
            });
            safeStorage.setItem('deus_ai_model', newModel);
            safeStorage.setItem('deus_ai_provider', provider === 'ollama' ? 'local' : provider);
        } catch(e) { console.error(e); }
    };

    const handleTerminalShellChange = (shellId) => {
        setTerminalShell(shellId);
        safeStorage.setItem(TERMINAL_SHELL_STORAGE_KEY, shellId);
        setShowShellMenu(false);
    };

    const saveMessages = async (newMsgs, targetId = chatId) => {
        if (!targetId) return;
        try {
            await fetch(`http://localhost:3001/api/chats/${targetId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: newMsgs })
            });
            window.dispatchEvent(new CustomEvent('chat-history-changed'));
        } catch (e) { console.error(e); }
    };

    const handleDeleteMsg = (idx) => {
        const updated = messages.filter((_, i) => i !== idx);
        setMessages(updated);
        saveMessages(updated);
    };

    const handleEditMsg = (idx, newContent) => {
        const updated = messages.slice(0, idx + 1);
        updated[idx] = { ...updated[idx], content: newContent };
        setMessages(updated);
        triggerGeneration(updated, chatId);
    };

    const handleRewind = async (idx) => {
        if (!window.confirm('Rewind conversation to this message? All created, modified, or deleted files after this point will be reverted.')) return;
        const removedMessages = messages.slice(idx);
        const rewound = messages.slice(0, idx);
        
        try {
            await fetch('http://localhost:3001/api/chat/rewind', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                body: JSON.stringify({ removedMessages, chatId }),
            });
            setTimeout(() => window.dispatchEvent(new CustomEvent('workspace-changed')), 150);
        } catch (e) {
            console.error('Failed to revert files on rewind:', e);
        }

        setMessages(rewound);
        saveMessages(rewound);
    };

    const handleRetry = (idx) => {
        // Drop the error message (and anything after it) and re-run from the prior history.
        const trimmed = messages.slice(0, idx);
        if (trimmed.length === 0) return;
        setMessages(trimmed);
        const resumeAssistant = trimmed[trimmed.length - 1].role === 'assistant';
        triggerGeneration(trimmed, chatId, resumeAssistant);
    };

    const handleStop = () => {
        userStoppedRef.current = true;
        const activeChatId = generationChatIdRef.current || chatId;

        // 1) Abort the HTTP stream so the UI stops waiting
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        // 2) Cancel Cursor run + kill OS processes (this is what actually stops loops)
        const headers = {
            'Content-Type': 'application/json',
            'x-chat-id': activeChatId || '',
        };
        fetch('http://localhost:3001/api/chat/stop', {
            method: 'POST',
            headers,
            body: JSON.stringify({ chatId: activeChatId }),
        }).catch(() => {});
        // forceAll=1 — kill every tracked agent process (fixes chatId-mismatch skips)
        const killAllUrl = activeChatId
            ? `http://localhost:3001/api/tasks/kill-all?chatId=${encodeURIComponent(activeChatId)}&forceAll=1`
            : 'http://localhost:3001/api/tasks/kill-all?forceAll=1';
        fetch(killAllUrl, { method: 'POST' }).catch(() => {});

        // 3) Don't auto-send queued follow-ups after an intentional Stop
        setMessageQueue([]);
        setLoading(false);
        window.dispatchEvent(new CustomEvent('ai-thinking', { detail: false }));
        clearInterval(timerRef.current);
    };

    const triggerGeneration = async (msgsArray, targetChatId, executingTools = false) => {
        // Local controller — never read abortControllerRef.current.signal after another run nulls it
        if (abortControllerRef.current) {
            try { abortControllerRef.current.abort(); } catch (_) { /* ignore */ }
        }
        const controller = new AbortController();
        abortControllerRef.current = controller;
        isTimeoutAbortRef.current = false;
        userStoppedRef.current = false;

        resetPreviewStreamingSession();
        setLoading(true);
        generationChatIdRef.current = targetChatId;
        window.dispatchEvent(new CustomEvent('ai-thinking', { detail: true }));
        setElapsed(0);
        
        try {
            await fetch(`http://localhost:3001/api/chats/${targetChatId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: msgsArray }),
                signal: controller.signal
            });
            window.dispatchEvent(new CustomEvent('chat-history-changed'));
        } catch(e) { 
            if (e.name === 'AbortError') {
                setLoading(false);
                window.dispatchEvent(new CustomEvent('ai-thinking', { detail: false }));
                if (abortControllerRef.current === controller) abortControllerRef.current = null;
                return;
            }
            console.error(e); 
        }

        const startTime = Date.now();
        timerRef.current = setInterval(() => {
            setElapsed(((Date.now() - startTime) / 1000).toFixed(1));
        }, 100);
        const streamTimeoutId = setTimeout(() => {
            isTimeoutAbortRef.current = true;
            try { controller.abort(); } catch (_) { /* ignore */ }
        }, STREAM_TIMEOUT_MS);

        let actualProvider = provider;
        if (actualProvider !== 'ollama' && availableModels.some(m => m.name === model)) {
            const knownCloud = ['gpt-', 'claude-', 'gemini-', 'composer', 'deepseek'];
            if (!knownCloud.some(k => model.toLowerCase().includes(k))) {
                actualProvider = 'ollama';
            }
        }

        try {
            const response = await fetch('http://localhost:3001/api/chat', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-chat-id': targetChatId || ''
                },
                body: JSON.stringify({
                    messages: prepareMessagesForChatApi(msgsArray),
                    model,
                    provider: actualProvider,
                    apiKeys: {
                        openai: localStorage.getItem('deus_api_key_openai') || '',
                        anthropic: localStorage.getItem('deus_api_key_anthropic') || '',
                        gemini: localStorage.getItem('deus_api_key_gemini') || '',
                        deepseek: localStorage.getItem('deus_api_key_deepseek') || '',
                        cursor: localStorage.getItem('deus_api_key_cursor') || '',
                        groq: localStorage.getItem('deus_api_key_groq') || '',
                        zai: localStorage.getItem('deus_api_key_zai') || '',
                    },
                    role,
                    enableTools: actualProvider === 'cursor' ? false : enableTools,
                    allowedTools,
                    permissions: systemAccess ? 'system' : 'workspace',
                    autoApprove,
                    autoApproveFiles,
                    executingTools,
                    stream: true,
                    terminalShell,
                    activeFile: activeFile?.path || null,
                    openFiles: (openFiles || []).map(f => f.path),
                    plugins: (() => {
                        try { return JSON.parse(localStorage.getItem('deus_plugins') || '[]'); }
                        catch { return []; }
                    })(),
                }),
                signal: controller.signal
            });

            if (response.status === 429) {
                const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
                clearInterval(timerRef.current);
                clearTimeout(streamTimeoutId);
                const errMsg = { role: 'system', content: `API Quota Exceeded (429 Too Many Requests). Please check your API limits or billing details.` };
                const finalMsgs = [...msgsArray, errMsg];
                setMessages(finalMsgs);
                await saveMessages(finalMsgs, targetChatId);
                setLoading(false);
                window.dispatchEvent(new CustomEvent('ai-thinking', { detail: false }));
                return;
            }

            if (!response.ok) {
                const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
                clearInterval(timerRef.current);
                clearTimeout(streamTimeoutId);
                let errText = await response.text().catch(() => 'Unknown error');
                let parsedErr = null;
                try { parsedErr = JSON.parse(errText); } catch (_) {}
                const friendly = parsedErr?.message?.content
                    || parsedErr?.error
                    || `API Error ${response.status}: ${errText.substring(0, 300)}`;
                const errMsg = { role: 'system', content: friendly };
                const finalMsgs = [...msgsArray, errMsg];
                setMessages(finalMsgs);
                await saveMessages(finalMsgs, targetChatId);
                setLoading(false);
                window.dispatchEvent(new CustomEvent('ai-thinking', { detail: false }));
                return;
            }

            if (response.headers.get('content-type')?.includes('application/x-ndjson')) {
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let currentText = '';
                let streamFinished = false;
                
                let tempMsg = { role: 'assistant', content: '', timestamp: nowIso() };
                let finalMsgs = executingTools
                    ? [...msgsArray]
                    : [...msgsArray, tempMsg];
                if (!executingTools) setMessages(finalMsgs);
                
                let buffer = '';
                
                while (true) {
                    if (streamFinished) break;
                    const { done, value } = await reader.read();
                    if (done) break;
                    
                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop();
                    
                    for (const line of lines) {
                        if (!line.trim()) continue;
                        try {
                            const parsed = JSON.parse(line);
                            if (parsed.type === 'chunk') {
                                currentText += parsed.content;
                                
                                let displayContent = cleanAssistantDisplayContent(currentText);

                                const previewMatch = displayContent.match(/\[DEUS_PREVIEW_URL:\s*(.+?)\]/);
                                if (previewMatch) {
                                    window.dispatchEvent(new CustomEvent('open-preview-url', { detail: previewMatch[1].trim() }));
                                    currentText = currentText.replace(previewMatch[0], '');
                                    displayContent = displayContent.replace(previewMatch[0], '');
                                }

                                if (/<tool>/i.test(currentText)) {
                                    displayContent = (displayContent || currentText.replace(/<tool>[\s\S]*$/, '').trim()) + '\n\n*Preparing tools...*';
                                }
                                if (executingTools && msgsArray.length > 0 && msgsArray[msgsArray.length - 1].role === 'assistant') {
                                    const updated = [...msgsArray];
                                    updated[updated.length - 1] = {
                                        ...updated[updated.length - 1],
                                        content: displayContent
                                    };
                                    setMessages(updated);
                                } else {
                                    tempMsg.content = displayContent + ' ▍';
                                    setMessages([...msgsArray, { ...tempMsg }]);
                                }
                            } else if (parsed.type === 'tool_chunk' || parsed.type === 'tool_preview') {
                                if (parsed.tool) {
                                    const tid = parsed.tool.id || parsed.tool.call_id || parsed.tool.callId;
                                    const st = String(parsed.tool.status || '').toLowerCase();
                                    if (tid) {
                                        if (st === 'completed' || st === 'error' || st === 'failed') markToolTiming(tid, 'end');
                                        else markToolTiming(tid, 'start');
                                    }
                                    tempMsg.toolCalls = upsertToolCall(tempMsg.toolCalls, parsed.tool);
                                    // Stamp duration onto completed tools for persistence
                                    if (tid && (st === 'completed' || st === 'error' || st === 'failed')) {
                                        const timing = toolTimingsRef.current[String(tid)];
                                        if (timing?.startedAt) {
                                            const ms = (timing.endedAt || Date.now()) - timing.startedAt;
                                            tempMsg.toolCalls = tempMsg.toolCalls.map((tc) => (
                                                String(tc.id) === String(tid) ? { ...tc, durationMs: ms } : tc
                                            ));
                                        }
                                    }
                                    tempMsg.tool_calls = tempMsg.toolCalls;
                                    const needsFileApproval = !autoApproveFiles && (tempMsg.toolCalls || []).some(
                                        t => FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined && !t.userAction
                                    );
                                    const needsSysApproval = (tempMsg.toolCalls || []).some(
                                        t => SYSTEM_RUN_TOOLS.includes(t.function?.name) && t.result === undefined && !t.userAction
                                    );
                                    if (needsFileApproval || needsSysApproval) {
                                        tempMsg.pendingApproval = true;
                                        // Stop per-tool timers at proposal time (AI work done; Approve wait doesn't count)
                                        freezeToolTimingIfAwaitingApproval(tempMsg.toolCalls, markToolTiming, toolTimingsRef);
                                    }

                                    if (executingTools && msgsArray.length > 0 && msgsArray[msgsArray.length - 1].role === 'assistant') {
                                        const updated = [...msgsArray];
                                        const last = { ...updated[updated.length - 1] };
                                        last.toolCalls = upsertToolCall(getMsgToolCalls(last), parsed.tool);
                                        last.tool_calls = last.toolCalls;
                                        if (needsFileApproval || needsSysApproval) {
                                            last.pendingApproval = true;
                                            freezeToolTimingIfAwaitingApproval(last.toolCalls, markToolTiming, toolTimingsRef);
                                        }
                                        updated[updated.length - 1] = last;
                                        setMessages(updated);
                                    } else {
                                        tempMsg.content = cleanAssistantDisplayContent(currentText) || tempMsg.content || '';
                                        setMessages([...msgsArray, { ...tempMsg }]);
                                    }
                                }
                                const preview = parseStreamingToolPreview(parsed.tool);
                                if (preview) {
                                    ensurePreviewFileOpen(preview.path, onOpenFile);
                                    dispatchPreviewStreaming(preview.path, preview.content);
                                    if (preview.path.endsWith('.html')) {
                                        const fileBasename = preview.path.split(/[/\\]/).pop();
                                        window.dispatchEvent(new CustomEvent('open-preview-url', { detail: `http://localhost:3001/workspace/${fileBasename}` }));
                                    }
                                }
                            } else if (parsed.type === 'finish') {
                                streamFinished = true;
                                setLoading(false);
                                window.dispatchEvent(new CustomEvent('ai-thinking', { detail: false }));
                                const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
                                clearInterval(timerRef.current);
                                clearTimeout(streamTimeoutId);

                                if (parsed.error) {
                                    const errContent = parsed.message?.content
                                        || `Error from backend: ${parsed.error}`;
                                    // Preserve any text that was already streamed before the error
                                    const preservedText = currentText ? cleanAssistantDisplayContent(currentText) : '';
                                    const finalContent = preservedText
                                        ? preservedText + '\n\n' + errContent
                                        : errContent;
                                    finalMsgs = [...msgsArray, {
                                        role: 'assistant',
                                        content: finalContent,
                                        responseTime: totalTime,
                                        isError: !preservedText, // Only mark as error if there's no real content
                                        errorInfo: parsed.errorInfo || parsed.message?.errorInfo || null
                                    }];
                                    setMessages(finalMsgs);
                                    await saveMessages(finalMsgs, targetChatId);
                                    continue;
                                }

                                if (!parsed.message) {
                                    finalMsgs = [...msgsArray, {
                                        role: 'assistant',
                                        content: cleanAssistantDisplayContent(currentText) || 'Response completed but no message was returned.',
                                        responseTime: totalTime
                                    }];
                                    setMessages(finalMsgs);
                                    await saveMessages(finalMsgs, targetChatId);
                                    continue;
                                }
                                
                                const assistantMsg = {
                                    ...parsed.message,
                                    responseTime: totalTime,
                                    timestamp: parsed.message.timestamp || tempMsg.timestamp || nowIso(),
                                };
                                
                                if (assistantMsg.content && typeof assistantMsg.content === 'string') {
                                    assistantMsg.content = cleanAssistantDisplayContent(assistantMsg.content);
                                }

                                // Prefer backend tool_calls; otherwise keep tools streamed via tool_chunk (Cursor)
                                let finishCalls = parsed.message.tool_calls?.length
                                    ? [...parsed.message.tool_calls]
                                    : [];
                                if (tempMsg.toolCalls?.length) {
                                    for (const streamed of tempMsg.toolCalls) {
                                        finishCalls = upsertToolCall(finishCalls, streamed);
                                    }
                                }
                                // Persist per-tool durations
                                finishCalls = finishCalls.map((tc) => {
                                    if (tc.durationMs != null) return tc;
                                    const timing = toolTimingsRef.current[String(tc.id)];
                                    if (timing?.startedAt) {
                                        const end = timing.endedAt || Date.now();
                                        return { ...tc, durationMs: end - timing.startedAt };
                                    }
                                    return tc;
                                });
                                if (finishCalls.length > 0) {
                                    assistantMsg.toolCalls = finishCalls;
                                    assistantMsg.tool_calls = finishCalls;
                                    const needsApproval = finishCalls.some(t => t.result === undefined && !t.userAction);
                                    const hasWebSearch = finishCalls.some(t => t.function?.name === 'search_web' && t.result === undefined && !t.userAction);
                                    const hasFileWrite = !autoApproveFiles && finishCalls.some(t => FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined && !t.userAction);
                                    const hasSystemRun = finishCalls.some(t => SYSTEM_RUN_TOOLS.includes(t.function?.name) && t.result === undefined && !t.userAction);
                                    if ((!autoApprove || hasWebSearch || hasFileWrite || hasSystemRun) && needsApproval) {
                                        assistantMsg.pendingApproval = true;
                                        freezeToolTimingIfAwaitingApproval(finishCalls, markToolTiming, toolTimingsRef);
                                    }
                                    finishCalls.forEach(t => {
                                        if (t.pendingWriteId || (FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined)) {
                                            t.pendingWriteId = t.pendingWriteId || t.id;
                                        }
                                        closeDeletedFile(t);
                                        openFilePreviewFromTool(t, onOpenFile);
                                        if (FILE_WRITE_TOOLS.includes(t.function?.name) && isFileWriteSuccess(t.result)) {
                                            acceptPreviewFile(t);
                                            window.dispatchEvent(new CustomEvent('workspace-changed'));
                                        }
                                    });
                                }

                                if (executingTools && msgsArray.length > 0 && msgsArray[msgsArray.length - 1].role === 'assistant') {
                                    const updated = [...msgsArray];
                                    const existing = { ...updated[updated.length - 1] };
                                    if (assistantMsg.toolCalls?.length) {
                                        // Merge: keep prior userAction flags if backend omitted them
                                        const prevCalls = existing.toolCalls || existing.tool_calls || [];
                                        existing.toolCalls = assistantMsg.toolCalls.map((t) => {
                                            const prev = prevCalls.find(p => p.id && t.id && p.id === t.id);
                                            return {
                                                ...t,
                                                userAction: t.userAction || prev?.userAction,
                                                pendingWriteId: t.pendingWriteId || prev?.pendingWriteId,
                                            };
                                        });
                                        existing.tool_calls = existing.toolCalls;
                                    }
                                    if (assistantMsg.content) {
                                        const prior = cleanAssistantDisplayContent(existing.content || '');
                                        existing.content = prior.includes('[Executed Tool:')
                                            ? prior + (assistantMsg.content ? '\n' + assistantMsg.content : '')
                                            : (assistantMsg.content || prior);
                                    }
                                    // Keep pausing when more tools still await approval
                                    existing.pendingApproval = !!assistantMsg.pendingApproval
                                        || !!(existing.toolCalls || []).some(t => !t.userAction && t.result === undefined);
                                    existing.responseTime = totalTime;
                                    updated[updated.length - 1] = existing;
                                    finalMsgs = updated;
                                } else {
                                    finalMsgs = [...msgsArray, assistantMsg];
                                }
                                setMessages(finalMsgs);
                                await saveMessages(finalMsgs, targetChatId);
                                break;
                            }
                        } catch(e) { console.error('Error parsing stream chunk', line, e); }
                    }
                }

                if (buffer.trim()) {
                    try {
                        const parsed = JSON.parse(buffer);
                        if (parsed.type === 'finish') {
                            streamFinished = true;
                            const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
                            clearInterval(timerRef.current);
                            clearTimeout(streamTimeoutId);
                            const assistantMsg = { ...parsed.message, responseTime: totalTime };
                            if (assistantMsg.content) assistantMsg.content = cleanAssistantDisplayContent(assistantMsg.content);
                            if (parsed.message?.tool_calls?.length) {
                                assistantMsg.toolCalls = parsed.message.tool_calls;
                                const hasWebSearch = parsed.message.tool_calls.some(t => t.function?.name === 'search_web' && t.result === undefined);
                                const hasFileWrite = !autoApproveFiles && parsed.message.tool_calls.some(t => FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined);
                                const hasSystemRun = parsed.message.tool_calls.some(t => SYSTEM_RUN_TOOLS.includes(t.function?.name) && t.result === undefined);
                                if ((!autoApprove || hasWebSearch || hasFileWrite || hasSystemRun) && parsed.message.tool_calls.some(t => t.result === undefined)) {
                                    assistantMsg.pendingApproval = true;
                                }
                                parsed.message.tool_calls.forEach(t => {
                                    if (FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined) {
                                        t.pendingWriteId = t.pendingWriteId || t.id;
                                    }
                                    openFilePreviewFromTool(t, onOpenFile);
                                    if (t.result && typeof t.result === 'string' && t.result.includes('[DEUS_PREVIEW_URL:')) {
                                        const match = t.result.match(/\[DEUS_PREVIEW_URL:\s*([^\]]+)\]/);
                                        if (match && match[1]) {
                                            window.dispatchEvent(new CustomEvent('open-preview-url', { detail: match[1] }));
                                        }
                                    }
                                    if (FILE_WRITE_TOOLS.includes(t.function?.name) && isFileWriteSuccess(t.result)) {
                                        acceptPreviewFile(t);
                                        window.dispatchEvent(new CustomEvent('workspace-changed'));
                                    }
                                });
                            }
                            finalMsgs = [...msgsArray, assistantMsg];
                            setMessages(finalMsgs);
                            await saveMessages(finalMsgs, targetChatId);
                        }
                    } catch (e) { console.error('Error parsing trailing stream buffer', e); }
                }

                if (!streamFinished) {
                    clearInterval(timerRef.current);
                    clearTimeout(streamTimeoutId);
                    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
                    const fallback = cleanAssistantDisplayContent(currentText) || 'The response ended unexpectedly. Please try again.';
                    finalMsgs = [...msgsArray, { role: 'assistant', content: fallback, responseTime: totalTime }];
                    setMessages(finalMsgs);
                    await saveMessages(finalMsgs, targetChatId);
                }
            } else {
                const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
                clearInterval(timerRef.current);
                clearTimeout(streamTimeoutId);

                const data = await response.json().catch(() => ({}));
                let finalMsgs = [...msgsArray];

                if (data.message) {
                    const assistantMsg = { ...data.message, responseTime: totalTime };
                    if (data.tool_calls && data.tool_calls.length > 0) {
                        assistantMsg.toolCalls = data.tool_calls;
                        const needsApproval = data.tool_calls.some(t => t.result === undefined);
                        const hasFileWrite = !autoApproveFiles && data.tool_calls.some(t => FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined);
                        const hasSystemRun = data.tool_calls.some(t => SYSTEM_RUN_TOOLS.includes(t.function?.name) && t.result === undefined);
                        if ((!autoApprove || hasFileWrite || hasSystemRun) && needsApproval) {
                            assistantMsg.pendingApproval = true;
                        }
                        data.tool_calls.forEach(t => {
                            if (FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined) {
                                t.pendingWriteId = t.pendingWriteId || t.id;
                            }
                            closeDeletedFile(t);
                            openFilePreviewFromTool(t, onOpenFile);
                            if (FILE_WRITE_TOOLS.includes(t.function?.name) && isFileWriteSuccess(t.result)) {
                                acceptPreviewFile(t);
                                window.dispatchEvent(new CustomEvent('workspace-changed'));
                            }
                        });
                    }
                    finalMsgs.push(assistantMsg);
                    setMessages(finalMsgs);
                    await saveMessages(finalMsgs, targetChatId);
                } else if (data.error) {
                    const friendly = data.message?.content || `Error from backend: ${data.error}`;
                    finalMsgs.push({ role: 'assistant', content: friendly, isError: true, errorInfo: data.errorInfo || data.message?.errorInfo || null });
                    setMessages(finalMsgs);
                    await saveMessages(finalMsgs, targetChatId);
                } else {
                    finalMsgs.push({ role: 'system', content: `Unexpected response from agent: ${JSON.stringify(data)}` });
                    setMessages(finalMsgs);
                }
            }
        } catch (e) {
            clearInterval(timerRef.current);
            clearTimeout(streamTimeoutId);
            const msg = String(e?.message || '');
            const isAbort = e?.name === 'AbortError' || /aborted|signal is aborted/i.test(msg);
            // Stale null controller race used to surface as "Cannot read properties of null (reading 'signal')"
            const isStaleSignal = /reading ['"]signal['"]/i.test(msg);
            setMessages(prev => {
                const updated = [...prev];
                if (isAbort || isStaleSignal) {
                    if (isTimeoutAbortRef.current) {
                        updated.push({ role: 'system', content: 'Request timed out after 5 minutes. Please try again with a shorter prompt.' });
                    } else if (!isStaleSignal || userStoppedRef.current) {
                        updated.push({ role: 'system', content: 'Generation stopped by user.' });
                    }
                    // isStaleSignal without stop → silent (a newer generation already owns the stream)
                } else {
                    updated.push({ role: 'assistant', content: `Network error: ${e.message || 'Connection failed'}.`, isError: true, errorInfo: { kind: 'network', title: 'Connection problem', detail: `Could not reach the backend (${e.message || 'connection failed'}).`, hint: 'Make sure the Deus backend server is running on port 3001.' } });
                }
                saveMessages(updated, targetChatId);
                return updated;
            });
        } finally {
            clearTimeout(streamTimeoutId);
            setLoading(false);
            window.dispatchEvent(new CustomEvent('ai-thinking', { detail: false }));
            if (abortControllerRef.current === controller) {
                abortControllerRef.current = null;
            }

            // After user Stop — do not drain the message queue (would restart the loop)
            if (userStoppedRef.current) {
                setMessageQueue([]);
                return;
            }

            setMessageQueue(queue => {
                if (queue.length === 0) return queue;
                const [next, ...rest] = queue;
                const userMsg = { role: 'user', content: next, timestamp: nowIso() };
                const chatIdForQueue = generationChatIdRef.current || targetChatId;
                setMessages(msgs => {
                    const newMsgs = [...msgs, userMsg];
                    Promise.resolve().then(() => triggerGeneration(newMsgs, chatIdForQueue));
                    return newMsgs;
                });
                return rest;
            });
        }
    };

    const commitPendingFileWrite = async (tool) => {
        const args = parseToolArgs(tool.function?.arguments);
        // Cursor Write args often omit fileText — do NOT default to '' (that clobbered staged content)
        let content = args.content ?? args.fileText ?? args.CodeContent ?? args.contents ?? null;
        const filePath = args.path || args.TargetFile || '';
        const candidate = tool.pendingWriteId || tool.id;
        const looksLikeToolId = /^(tool[_-]|call[_-]|fc_|toolu_|chatcmpl)/i.test(String(candidate || ''));

        const norm = (p) => String(p || '').replace(/\\/g, '/').toLowerCase();
        const want = norm(filePath);

        // Always resolve real pending id by path first (Cursor tool_* ≠ staged fs-/pw- ids)
        let pid = null;
        if (filePath) {
            try {
                const listRes = await fetch(`http://localhost:3001/api/pending-writes?chatId=${encodeURIComponent(chatId || '')}`);
                const list = await listRes.json().catch(() => []);
                const match = (Array.isArray(list) ? list : []).find((p) => {
                    const a = norm(p.path);
                    const b = norm(p.targetPath);
                    return a === want || b === want || a.endsWith('/' + want) || want.endsWith('/' + a)
                        || a.split('/').pop() === want.split('/').pop();
                });
                if (match?.id) {
                    pid = match.id;
                    // Prefer staged pending content when tool args have no body
                    if ((content == null || content === '') && match.content) {
                        content = match.content;
                    }
                }
            } catch (_) { /* ignore */ }
        }
        if (!pid && candidate && !looksLikeToolId) pid = candidate;
        // Last resort: send tool id with path so backend can stage-then-approve
        if (!pid) pid = candidate || `pw-${Date.now().toString(36)}`;

        // Omit empty content so approve keeps already-staged non-empty bytes
        const body = { path: filePath, chatId };
        if (content != null && String(content).length > 0) body.content = content;

        const res = await fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pid)}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        // A 404 means the backend no longer holds this pending (server restart before we
        // added durable rehydration, or it was already consumed). The card is stale — clear
        // it instead of erroring on every click / re-firing an unrecoverable retry.
        if (res.status === 404) {
            tool.pendingWriteId = pid;
            return true;
        }
        if (!res.ok) throw new Error(data.error || 'Approve failed — pending write not found');
        if (data.id) tool.pendingWriteId = data.id;
        else tool.pendingWriteId = pid;
        return true;
    };

    /** Ordered queue of items awaiting approval (message tools first, then orphan pending writes). */
    const collectPendingApprovalQueue = () => {
        const current = messagesRef.current || messages;
        const queue = [];
        const seen = new Set();
        for (let mi = 0; mi < current.length; mi++) {
            const calls = getMsgToolCalls(current[mi]);
            for (let ti = 0; ti < calls.length; ti++) {
                const t = calls[ti];
                if (t.userAction || t.result !== undefined) continue;
                const key = String(t.pendingWriteId || t.id || `${mi}:${ti}`);
                if (seen.has(key)) continue;
                seen.add(key);
                queue.push({ kind: 'tool', msgIdx: mi, toolIdx: ti, tool: t, key });
            }
        }
        for (const pw of (cursorPendingWritesRef.current || [])) {
            const key = String(pw.id);
            if (seen.has(key)) continue;
            seen.add(key);
            queue.push({ kind: 'orphan', pending: pw, key });
        }
        return queue;
    };

    /** Approve only the next item in creation order (Approve 1/N). */
    const handleApproveNext = async () => {
        const queue = collectPendingApprovalQueue();
        if (!queue.length || loading) return;
        const next = queue[0];
        if (next.kind === 'tool') {
            await handleToolAction(next.msgIdx, next.toolIdx, 'approved');
            return;
        }
        // Orphan pending write — approve via API then sync message state
        const pw = next.pending;
        try {
            await fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pw.id)}/approve`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                body: JSON.stringify({ content: pw.content || '', path: pw.path, chatId }),
            });
        } catch (e) {
            console.error('Approve next — orphan failed:', e);
            return;
        }
        setCursorPendingWrites((prev) => prev.filter((x) => String(x.id) !== String(pw.id)));
        const current = messagesRef.current || messages;
        let msgIdx = -1;
        for (let i = current.length - 1; i >= 0; i--) {
            if (current[i]?.role === 'assistant') { msgIdx = i; break; }
        }
        let nextMessages = current;
        if (msgIdx >= 0) {
            const calls = [...getMsgToolCalls(current[msgIdx])];
            const ci = calls.findIndex((t) => String(t.pendingWriteId || t.id) === String(pw.id));
            if (ci >= 0) {
                calls[ci] = {
                    ...calls[ci],
                    userAction: 'approved',
                    result: `File successfully written: ${pw.path || 'file'}`,
                };
            }
            const hasMore = calls.some((t) => !t.userAction && t.result === undefined)
                || (cursorPendingWritesRef.current || []).some((x) => String(x.id) !== String(pw.id));
            nextMessages = current.map((m, i) => (
                i === msgIdx
                    ? { ...m, toolCalls: calls, tool_calls: calls, pendingApproval: hasMore }
                    : m
            ));
            setMessages(nextMessages);
            saveMessages(nextMessages, chatId);
        }
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('accept-preview-file', { detail: { path: pw.path } }));
            setTimeout(() => window.dispatchEvent(new CustomEvent('workspace-changed')), 200);
        }, 50);
        const still = collectPendingApprovalQueue().filter((q) => q.key !== String(pw.id));
        if (!still.length) {
            setTimeout(() => {
                try { triggerGeneration(nextMessages, chatId, true); } catch (e) {
                    console.error('continue after approve-next failed:', e);
                }
            }, 100);
        }
    };

    /** Approve every pending file-write / command, then continue once. */
    const handleApproveAll = async () => {
        try {
            const current = messagesRef.current || messages;
            let msgIdx = -1;
            for (let i = current.length - 1; i >= 0; i--) {
                const calls = getMsgToolCalls(current[i]);
                if (calls.some((t) => !t.userAction && t.result === undefined)) {
                    msgIdx = i;
                    break;
                }
            }
            if (msgIdx < 0 && !cursorPendingWritesRef.current.length) return;

            const msg = msgIdx >= 0 ? current[msgIdx] : null;
            const calls = msg ? [...getMsgToolCalls(msg)] : [];
            const pendingIdxs = calls
                .map((t, ti) => (!t.userAction && t.result === undefined ? ti : -1))
                .filter((ti) => ti >= 0);

            for (const toolIdx of pendingIdxs) {
                const prevTool = calls[toolIdx] || {};
                const tool = {
                    ...prevTool,
                    function: { name: 'tool', arguments: '{}', ...(prevTool.function || {}) },
                };
                if (tool.function.arguments == null) tool.function.arguments = '{}';
                const isFileWrite = FILE_WRITE_TOOLS.includes(tool.function.name);
                const isTerminalTool = SYSTEM_RUN_TOOLS.includes(tool.function.name);
                tool.userAction = 'approved';

                if (isFileWrite) {
                    try {
                        await commitPendingFileWrite(tool);
                    } catch (e) {
                        console.error('Approve all — file commit failed:', e);
                        continue;
                    }
                    const args = parseToolArgs(tool.function.arguments);
                    const path = args.path || args.TargetFile || 'file';
                    tool.result = `File successfully written: ${path}`;
                    setCursorPendingWrites((prev) => prev.filter((x) => String(x.id) !== String(tool.pendingWriteId || tool.id)));
                    setTimeout(() => {
                        acceptPreviewFile(tool);
                        setTimeout(() => window.dispatchEvent(new CustomEvent('workspace-changed')), 200);
                    }, 50);
                } else {
                    tool.result = undefined;
                }
                calls[toolIdx] = tool;
            }

            // Orphan Cursor pending writes not linked to a tool card
            const known = new Set(calls.map((t) => String(t.pendingWriteId || t.id)));
            const orphans = (cursorPendingWritesRef.current || []).filter((pw) => !known.has(String(pw.id)));
            for (const pw of orphans) {
                try {
                    await fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pw.id)}/approve`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                        body: JSON.stringify({ content: pw.content || '', path: pw.path, chatId }),
                    });
                    setTimeout(() => {
                        window.dispatchEvent(new CustomEvent('accept-preview-file', { detail: { path: pw.path } }));
                        setTimeout(() => window.dispatchEvent(new CustomEvent('workspace-changed')), 200);
                    }, 50);
                } catch (e) {
                    console.error('Approve all — orphan commit failed:', e);
                }
            }
            if (orphans.length) {
                setCursorPendingWrites((prev) => prev.filter((x) => !orphans.some((o) => String(o.id) === String(x.id))));
            }

            const nextMessages = msgIdx >= 0
                ? current.map((m, i) => (
                    i === msgIdx
                        ? { ...m, toolCalls: calls, tool_calls: calls, pendingApproval: false }
                        : m
                ))
                : current;
            setMessages(nextMessages);
            saveMessages(nextMessages, chatId);
            // Only re-invoke the model when a non-write tool (run/exec) was approved and needs its
            // result fed back. A batch of pure file writes is complete — do not open a bonus turn
            // that could tack on an unnecessary run + re-edit.
            const approvedNeedsExec = calls.some((t) => t.userAction === 'approved' && t.result === undefined && !FILE_WRITE_TOOLS.includes(t.function?.name));
            if (approvedNeedsExec) {
                setTimeout(() => {
                    try {
                        triggerGeneration(nextMessages, chatId, true);
                    } catch (e) {
                        console.error('continue after approve-all failed:', e);
                    }
                }, 100);
            }
        } catch (err) {
            console.error('handleApproveAll failed:', err);
        }
    };

    /** Approve/reject exactly one tool; keep the rest queued for the next step. */
    const handleToolAction = async (msgIdx, toolIdx, action, options = {}) => {
        try {
            const current = messagesRef.current || messages;
            const msg = current[msgIdx];
            if (!msg) return;

            const calls = [...getMsgToolCalls(msg)];
            if (!calls[toolIdx]) return;
            const prevTool = calls[toolIdx] || {};
            if (prevTool.userAction && !options.alreadyCommitted) return;
            if (prevTool.result !== undefined && !options.alreadyCommitted) return;

            const tool = {
                ...prevTool,
                function: { name: 'tool', arguments: '{}', ...(prevTool.function || {}) },
            };
            if (tool.function.arguments == null) tool.function.arguments = '{}';

            const isTerminalTool = SYSTEM_RUN_TOOLS.includes(tool.function.name);
            const isFileWrite = FILE_WRITE_TOOLS.includes(tool.function.name);
            let targetPathForOpen = null;

            tool.userAction = action;
            if (action === 'rejected') {
                tool.result = 'Error: User rejected the tool call.';
                if (isFileWrite) {
                    const pid = tool.pendingWriteId || tool.id;
                    const args = parseToolArgs(tool.function?.arguments);
                    const bodyPath = args.path || args.TargetFile || null;
                    if (pid && !options.alreadyCommitted) {
                        await fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pid)}/reject`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                            body: JSON.stringify({ path: bodyPath, chatId })
                        }).catch(() => {});
                    }
                    // Defer Monaco discard so DiffEditor can detach cleanly and tab closes immediately
                    setTimeout(() => {
                        discardPreviewFile(tool);
                        if (bodyPath) {
                            window.dispatchEvent(new CustomEvent('discard-preview-file', { detail: { path: bodyPath } }));
                        }
                    }, 0);
                    setCursorPendingWrites(prev => prev.filter(x => String(x.id) !== String(pid)));
                }
            } else if (isFileWrite && options.alreadyCommitted) {
                if (options.finalContent != null) {
                    const args = parseToolArgs(tool.function.arguments);
                    args.content = options.finalContent;
                    if (args.fileText != null) args.fileText = options.finalContent;
                    if (args.CodeContent != null) args.CodeContent = options.finalContent;
                    tool.function.arguments = JSON.stringify(args);
                }
                const args = parseToolArgs(tool.function.arguments);
                targetPathForOpen = args.path || args.TargetFile || 'file';
                tool.result = `File successfully written: ${targetPathForOpen}`;
                setCursorPendingWrites(prev => prev.filter(x => String(x.id) !== String(tool.pendingWriteId || tool.id)));
            } else if (isFileWrite) {
                try {
                    await commitPendingFileWrite(tool);
                } catch (e) {
                    console.error(e);
                    return;
                }
                const args = parseToolArgs(tool.function.arguments);
                targetPathForOpen = args.path || args.TargetFile || 'file';
                tool.result = `File successfully written: ${targetPathForOpen}`;
                setCursorPendingWrites(prev => prev.filter(x => String(x.id) !== String(tool.pendingWriteId || tool.id)));
            } else {
                // Approved system/command — leave result undefined so backend executes it
                tool.result = undefined;
                if (isTerminalTool) {
                    window.dispatchEvent(new CustomEvent('open-terminal'));
                    const args = parseToolArgs(tool.function.arguments);
                    if (args.command || args.CommandLine || args.cmd) {
                        setTimeout(() => {
                            window.dispatchEvent(new CustomEvent('send-terminal-command', { detail: { command: args.command || args.CommandLine || args.cmd } }));
                        }, 150);
                    }
                }
            }

            calls[toolIdx] = tool;
            const approvedKey = String(tool.pendingWriteId || tool.id || '');
            const orphanLeft = (cursorPendingWritesRef.current || []).some(
                (pw) => String(pw.id) !== approvedKey
            );
            const hasMore = calls.some(t => !t.userAction && t.result === undefined) || orphanLeft;
            const nextMessages = current.map((m, i) => (
                i === msgIdx
                    ? { ...m, toolCalls: calls, tool_calls: calls, pendingApproval: hasMore }
                    : m
            ));
            setMessages(nextMessages);
            saveMessages(nextMessages, chatId);

            // Accept only — delay workspace refresh; do not re-open the same file (Monaco thrash)
            if (isFileWrite && action === 'approved') {
                setTimeout(() => {
                    try {
                        acceptPreviewFile(tool);
                        setTimeout(() => {
                            window.dispatchEvent(new CustomEvent('workspace-changed'));
                        }, 200);
                    } catch (e) {
                        console.error('accept preview after approve failed:', e);
                    }
                }, 50);
            }

            // Continue when: (1) a command needs backend execution, (2) approved queue finishes, or (3) tool is rejected (AI acknowledges rejection)
            const needsBackendExec = action === 'approved' && !isFileWrite && tool.result === undefined;
            const shouldContinue = needsBackendExec || (action === 'approved' && !hasMore && !isFileWrite) || (action === 'rejected' && !hasMore);
            if (shouldContinue) {
                setTimeout(() => {
                    try {
                        triggerGeneration(nextMessages, chatId, true);
                    } catch (e) {
                        console.error('continue after tool action failed:', e);
                    }
                }, isFileWrite ? 80 : 0);
            }
        } catch (err) {
            console.error('handleToolAction failed:', err);
        }
    };

    const generateIdea = async () => {
        if (ideaLoading) return;
        setIdeaLoading(true);
        const startedAt = Date.now();
        try {
            const res = await fetch('http://localhost:3001/api/chat/generate-idea', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    provider,
                    model,
                    apiKeys: {
                        openai: localStorage.getItem('deus_api_key_openai') || '',
                        anthropic: localStorage.getItem('deus_api_key_anthropic') || '',
                        gemini: localStorage.getItem('deus_api_key_gemini') || '',
                        deepseek: localStorage.getItem('deus_api_key_deepseek') || '',
                        cursor: localStorage.getItem('deus_api_key_cursor') || '',
                        groq: localStorage.getItem('deus_api_key_groq') || '',
                        zai: localStorage.getItem('deus_api_key_zai') || '',
                    },
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.idea) {
                setInput(prev => prev ? `${prev}\n${data.idea}` : data.idea);
            } else {
                const randomIdea = promptIdeas[Math.floor(Math.random() * promptIdeas.length)];
                setInput(prev => prev ? `${prev}\n${randomIdea}` : randomIdea);
            }
        } catch (_) {
            const randomIdea = promptIdeas[Math.floor(Math.random() * promptIdeas.length)];
            setInput(prev => prev ? `${prev}\n${randomIdea}` : randomIdea);
        } finally {
            // Keep the loading circle visible for at least ~450ms so it never just flashes.
            const wait = Math.max(0, 450 - (Date.now() - startedAt));
            setTimeout(() => setIdeaLoading(false), wait);
        }
    };

    const MAX_ATTACH_BYTES = 4 * 1024 * 1024; // 4MB per file cap (keeps chat JSON sane)
    const handleFilesSelected = (fileList) => {
        const files = Array.from(fileList || []);
        for (const file of files) {
            if (file.size > MAX_ATTACH_BYTES) {
                alert(`"${file.name}" is larger than 4MB and was skipped.`);
                continue;
            }
            const isImage = (file.type || '').startsWith('image/');
            const reader = new FileReader();
            reader.onload = () => {
                setAttachments(prev => [...prev, {
                    name: file.name,
                    size: file.size,
                    type: file.type || 'application/octet-stream',
                    isImage,
                    dataUrl: isImage ? reader.result : null,
                    text: !isImage ? String(reader.result).slice(0, 100000) : null,
                }]);
            };
            reader.onerror = () => console.error('Failed to read file', file.name);
            if (isImage) reader.readAsDataURL(file);
            else reader.readAsText(file);
        }
    };
    const removeAttachment = (i) => setAttachments(prev => prev.filter((_, idx) => idx !== i));

    const handleSend = async (forcedInput = null) => {
        const textToUse = forcedInput !== null ? forcedInput : input;
        if (!textToUse.trim() && attachments.length === 0) return;

        if (loading) {
            if (textToUse.trim()) {
                setMessageQueue(prev => [...prev, textToUse.trim()]);
                setInput('');
            }
            return;
        }

        let targetChatId = chatId;
        let isNewChat = false;

        if (!targetChatId) {
            try {
                const res = await fetch('http://localhost:3001/api/chats', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title: textToUse.substring(0, 30) + (textToUse.length > 30 ? '...' : ''), folderId: 'default' })
                });
                const data = await res.json();
                targetChatId = data.id;
                isNewChat = true;
                if (onChatCreated) onChatCreated(targetChatId);
                window.dispatchEvent(new CustomEvent('chat-history-changed'));
            } catch (e) {
                console.error('Failed to auto-create chat', e);
                return;
            }
        }

        const userMsg = {
            role: 'user',
            content: textToUse,
            timestamp: nowIso(),
            ...(attachments.length ? { attachments } : {}),
        };
        const newMessages = [...messages, userMsg];
        setMessages(newMessages);
        setInput('');
        setAttachments([]);

        triggerGeneration(newMessages, targetChatId);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative' }}>
            <style>{`
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                .msg-row:hover .msg-actions { opacity: 1 !important; }
                .chat-toolbar-container { container-type: inline-size; }
                @container (max-width: 350px) {
                    .toolbar-text { display: none !important; }
                }
                .chat-header-bar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--border-color); background: var(--bg-secondary); flex-shrink: 0; flex-wrap: wrap; min-height: 44px; }
                .model-menu-dropdown { position: absolute; top: calc(100% + 4px); left: 0; z-index: 2000; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 6px; display: flex; flex-direction: column; gap: 2px; min-width: 280px; max-width: 380px; box-shadow: 0 8px 24px rgba(0,0,0,0.6); max-height: 60vh; overflow-y: auto; }
            `}</style>

            {/* ── Sticky top header: Model selector ── */}
            <div className="chat-header-bar">
                {/* Model selector */}
                <div style={{ position: 'relative', flexShrink: 0 }}>
                    <button
                        onClick={() => { setShowModelMenu(!showModelMenu); setShowRoleMenu(false); setShowShellMenu(false); }}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-primary)', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', padding: '5px 10px', borderRadius: 'var(--radius-md)', fontWeight: 500, boxShadow: '0 2px 8px rgba(0,0,0,0.2)', cursor: 'pointer', whiteSpace: 'nowrap' }}
                    >
                        <Cpu size={13} />
                        <span style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{model}</span>
                        <ChevronDown size={12} />
                    </button>
                    {showModelMenu && (
                        <div className="model-menu-dropdown">
                            {(() => {
                                let displayModels = availableModels;
                                if (provider === 'openai') displayModels = [{name: 'gpt-4o'}, {name: 'gpt-4-turbo'}, {name: 'gpt-3.5-turbo'}];
                                if (provider === 'anthropic') displayModels = [{name: 'claude-3-5-sonnet-20240620'}, {name: 'claude-3-opus-20240229'}, {name: 'claude-3-haiku-20240307'}];
                                if (provider === 'gemini') displayModels = [{name: 'gemini-1.5-pro'}, {name: 'gemini-1.5-flash'}];
                                if (provider === 'deepseek') displayModels = [{name: 'deepseek-coder'}, {name: 'deepseek-chat'}];
                                if (provider === 'cursor') displayModels = [{name: 'composer-2.5'}, {name: 'composer-2'}, {name: 'claude-4.5-sonnet-thinking'}, {name: 'gpt-5.2'}];
                                if (provider === 'groq') displayModels = [{name: 'llama-3.3-70b-versatile'}, {name: 'llama-3.1-8b-instant'}];
                                if (provider === 'zai') displayModels = [{name: 'glm-4.5-flash'}, {name: 'glm-4.7-flash'}, {name: 'glm-5.2'}, {name: 'glm-5.1'}, {name: 'glm-5'}, {name: 'glm-5-turbo'}, {name: 'glm-4.7'}, {name: 'glm-4.7-flashx'}, {name: 'glm-4.6'}, {name: 'glm-4.5'}, {name: 'glm-4.5-x'}, {name: 'glm-4.5-air'}, {name: 'glm-4.5-airx'}, {name: 'glm-4-32b-0414-128k'}, {name: 'glm-5v-turbo'}, {name: 'glm-4.6v'}, {name: 'glm-4.6v-flashx'}, {name: 'glm-4.5v'}, {name: 'glm-4.6v-flash'}];
                                if (!displayModels.find(m => m.name === model)) displayModels = [{name: model}, ...displayModels];
                                return displayModels.map(m => (
                                    <button key={m.name} onClick={() => { setModel(m.name); setShowModelMenu(false); saveModelToConfig(m.name); }}
                                        style={{ padding: '8px 12px', textAlign: 'left', fontSize: '13.5px', lineHeight: '1.4', fontFamily: 'monospace', borderRadius: '4px', background: model === m.name ? 'var(--bg-tertiary)' : 'transparent', color: model === m.name ? 'var(--accent-primary)' : 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer', border: 'none' }}>
                                        {m.name}
                                    </button>
                                ));
                            })()}
                            <div style={{ height: '1px', background: 'var(--border-color)', margin: '4px 0' }} />
                            <button
                                onClick={(e) => { e.stopPropagation(); setShowModelMenu(false); window.dispatchEvent(new CustomEvent('open-settings', { detail: { section: 'provider' } })); }}
                                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 8px', textAlign: 'left', fontSize: '11px', borderRadius: '4px', color: 'var(--text-secondary)', background: 'transparent', cursor: 'pointer', border: 'none' }}
                            >
                                <Settings size={12} /> Configure API Provider
                            </button>
                        </div>
                    )}
                </div>

                {/* Provider badge */}
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', background: 'var(--bg-tertiary)', padding: '3px 8px', borderRadius: '10px', border: '1px solid var(--border-color)', textTransform: 'uppercase', letterSpacing: '0.5px', flexShrink: 0 }}>
                    {provider}
                </span>

                {/* Model Capabilities Tags */}
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center', marginLeft: 'auto' }}>
                    {getModelCapabilities(model, provider).map((cap, i) => (
                        <span key={i} title={cap.label} aria-label={cap.label} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '6px', background: 'rgba(0, 255, 70, 0.06)', border: '1px solid rgba(0, 255, 70, 0.22)', color: '#00ff46', flexShrink: 0, boxShadow: '0 0 8px rgba(0, 255, 70, 0.06)' }}>
                            {React.cloneElement(cap.icon, { size: 11 })}
                        </span>
                    ))}
                    <div style={{ width: '1px', height: '16px', background: 'rgba(255, 255, 255, 0.12)', margin: '0 2px' }}></div>
                    <span title="DEUS Web Search" aria-label="DEUS Web Search" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '6px', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.38)', color: '#38bdf8', flexShrink: 0, boxShadow: '0 0 8px rgba(56, 189, 248, 0.14)' }}>
                        <Globe size={11} />
                    </span>
                    <span title="Finance Intelligence" aria-label="Finance Intelligence" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '6px', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.38)', color: '#38bdf8', flexShrink: 0, boxShadow: '0 0 8px rgba(56, 189, 248, 0.14)' }}>
                        <LineChart size={11} />
                    </span>
                </div>

            </div>

            <div style={{ flex: 1, position: 'relative', overflow: 'hidden', backgroundColor: '#050507', display: 'flex', flexDirection: 'column' }}>
                <div id="asciiBackgroundPattern" aria-hidden="true" style={{ display: 'none' }}></div>
                {/* Fixed background layer — stays stationary when scrolling messages */}
                <div id="chatPatternBg" className="chat-pattern-bg" aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: messages.length === 0 ? 1 : 0.5, overflow: 'hidden', transition: 'opacity 0.5s' }}>
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, #000 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0) 80%, #000 100%)', zIndex: 2 }}></div>
                </div>

                {chatId && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: messages.length === 0 ? 1 : 0.35, transition: 'opacity 0.5s', pointerEvents: 'none', zIndex: 0 }}>
                        <AsciiBackground />
                    </div>
                )}

                {/* Scrollable messages container */}
                <div onScroll={handleMessagesScroll} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '16px', display: 'flex', flexDirection: 'column', gap: '20px', position: 'relative', zIndex: 1 }}>
                    {!chatId && (
                        <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '40px', zIndex: 1 }}>
                            <p style={{ fontSize: '14px' }}>Select or create a chat history to begin.</p>
                        </div>
                    )}

                {(() => {
                    const totalPendingQueue = collectPendingApprovalQueue();
                    const totalPendingCount = totalPendingQueue.length;
                    return messages.map((msg, idx) => (
                        <div key={idx} style={{ zIndex: 1 }}>
                            <MessageBubble
                                msg={msg}
                                idx={idx}
                                liveToolOutput={liveToolOutput}
                                toolStatuses={toolStatuses}
                                toolTimings={toolTimings}
                                onDelete={handleDeleteMsg}
                                onEdit={handleEditMsg}
                                onRewind={handleRewind}
                                onToolAction={handleToolAction}
                                onOpenFile={onOpenFile}
                                onRetry={handleRetry}
                                chatId={chatId}
                                provider={provider}
                                onApproveAll={handleApproveAll}
                                pendingCount={totalPendingCount}
                                ttsEnabled={ttsEnabled}
                            />
                        </div>
                    ));
                })()}
                {loading && <ThinkingIndicator elapsed={elapsed} />}
                {messageQueue.length > 0 && (
                    <div style={{
                        alignSelf: 'center', fontSize: '11px', color: 'var(--text-muted)',
                        background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)', padding: '6px 12px', maxWidth: '90%'
                    }}>
                        {messageQueue.length} message{messageQueue.length > 1 ? 's' : ''} queued — will send after current response
                        <div style={{ marginTop: '4px', fontSize: '10px', opacity: 0.8, fontStyle: 'italic' }}>
                            {messageQueue.map((q, i) => (
                                <div key={i} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {i + 1}. {q.length > 60 ? q.substring(0, 60) + '…' : q}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {showScrollBottomBtn && (
                <button
                    onClick={() => {
                        userScrolledUpRef.current = false;
                        setShowScrollBottomBtn(false);
                        scrollToBottom(true);
                    }}
                    style={{
                        position: 'absolute',
                        bottom: '90px',
                        right: '24px',
                        zIndex: 100,
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: '50%',
                        width: '34px',
                        height: '34px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                        transition: 'all 0.2s ease',
                    }}
                    title="Scroll to bottom"
                >
                    <ChevronDown size={18} />
                </button>
            )}
        </div>

            <div style={{ padding: '16px', position: 'relative', overflow: 'visible', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {/* Sticky fallback only for pending files not already shown in a message */}
                {!autoApproveFiles && cursorPendingWrites.length > 0 && (() => {
                    const known = new Set();
                    for (const m of messages) {
                        for (const t of getMsgToolCalls(m)) {
                            if (t.pendingWriteId) known.add(String(t.pendingWriteId));
                            if (t.id) known.add(String(t.id));
                        }
                    }
                    const orphans = cursorPendingWrites.filter(pw => !known.has(String(pw.id)));
                    if (!orphans.length) return null;
                    const pw = orphans[0];
                    const queueLabel = orphans.length > 1 ? `1/${orphans.length}` : '';
                    return (
                        <PendingFileWriteCard
                            pendingId={pw.id}
                            filePath={pw.path}
                            initialContent={pw.content || ''}
                            originalContent={pw.originalContent || ''}
                            chatId={chatId}
                            deleteRequested={!!pw.deleteRequested}
                            queueLabel={queueLabel}
                            onApproved={(finalContent) => {
                                // Card already committed via API — sync state only; continue only when queue empty
                                setCursorPendingWrites(prev => prev.filter(x => x.id !== pw.id));
                                const current = messagesRef.current || messages;
                                let nextMessages = current.map((m) => {
                                    const calls = getMsgToolCalls(m);
                                    if (!calls.length) return m;
                                    const nextCalls = calls.map((t) => {
                                        if (String(t.pendingWriteId || t.id) !== String(pw.id)
                                            && !String(getFileToolPath(t) || '').endsWith(String(pw.path || '').split(/[/\\]/).pop() || '___')) {
                                            return t;
                                        }
                                        return {
                                            ...t,
                                            userAction: 'approved',
                                            result: `File successfully written: ${pw.path || 'file'}`,
                                            function: {
                                                ...t.function,
                                                arguments: JSON.stringify({
                                                    ...parseToolArgs(t.function?.arguments),
                                                    path: pw.path,
                                                    content: finalContent ?? pw.content ?? '',
                                                }),
                                            },
                                        };
                                    });
                                    const stillPending = nextCalls.some(x => !x.userAction && x.result === undefined)
                                        || (cursorPendingWritesRef.current || []).some((x) => String(x.id) !== String(pw.id));
                                    return { ...m, toolCalls: nextCalls, tool_calls: nextCalls, pendingApproval: stillPending };
                                });
                                setMessages(nextMessages);
                                saveMessages(nextMessages, chatId);
                                setTimeout(() => {
                                    window.dispatchEvent(new CustomEvent('accept-preview-file', { detail: { path: pw.path } }));
                                    setTimeout(() => window.dispatchEvent(new CustomEvent('workspace-changed')), 200);
                                }, 50);
                                const still = (cursorPendingWritesRef.current || []).filter((x) => String(x.id) !== String(pw.id));
                                const toolsLeft = nextMessages.some((m) => getMsgToolCalls(m).some((t) => !t.userAction && t.result === undefined));
                                if (!still.length && !toolsLeft) {
                                    setTimeout(() => {
                                        try { triggerGeneration(nextMessages, chatId, true); } catch (e) {
                                            console.error('continue after orphan approve failed:', e);
                                        }
                                    }, 100);
                                }
                            }}
                            onRejected={() => {
                                setCursorPendingWrites(prev => prev.filter(x => x.id !== pw.id));
                                setMessages((prev) => prev.map((m) => {
                                    const calls = getMsgToolCalls(m);
                                    if (!calls.length) return m;
                                    const nextCalls = calls.map((t) => {
                                        if (String(t.pendingWriteId || t.id) !== String(pw.id)) return t;
                                        return {
                                            ...t,
                                            userAction: 'rejected',
                                            result: 'Error: User rejected the tool call.',
                                        };
                                    });
                                    const stillPending = nextCalls.some(x => !x.userAction && x.result === undefined);
                                    return { ...m, toolCalls: nextCalls, tool_calls: nextCalls, pendingApproval: stillPending };
                                }));
                                setTimeout(() => {
                                    window.dispatchEvent(new CustomEvent('discard-preview-file', { detail: { path: pw.path } }));
                                }, 50);
                            }}
                        />
                    );
                })()}
                {autoApproveFiles && (
                    <div dir="rtl" style={{ fontSize: 11, color: '#fbbf24', padding: '6px 8px', background: 'rgba(251,191,36,0.08)', borderRadius: 6, border: '1px solid rgba(251,191,36,0.25)' }}>
                        מצב &quot;מאשר תמיד&quot; פעיל — קבצים נשמרים בלי בקשת אישור. כבה בהגדרות הכלים אם תרצה לאשר ידנית.
                    </div>
                )}
                {/* Approve next (1/N) + Approve all — sequential queue */}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', zIndex: 300 }}>
                    {(() => {
                        const queue = collectPendingApprovalQueue();
                        const pendingCount = queue.length;
                        if (pendingCount < 1 || loading) return null;
                        const nextLabel = queue[0]?.kind === 'orphan'
                            ? String(queue[0].pending?.path || 'file').split(/[/\\]/).pop()
                            : (() => {
                                const t = queue[0].tool;
                                const name = t?.function?.name || '';
                                if (FILE_WRITE_TOOLS.includes(name)) {
                                    return String(getFileToolPath(t) || 'file').split(/[/\\]/).pop();
                                }
                                return 'command';
                            })();
                        return (
                            <>
                                <button
                                    type="button"
                                    onClick={handleApproveNext}
                                    title={`Approve next: ${nextLabel}`}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        padding: '7px 12px',
                                        fontSize: 12,
                                        fontWeight: 650,
                                        borderRadius: 8,
                                        border: '1px solid rgba(251, 191, 36, 0.5)',
                                        background: 'rgba(251, 191, 36, 0.12)',
                                        color: '#fbbf24',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <Check size={14} />
                                    Approve 1/{pendingCount}
                                </button>
                                {pendingCount > 1 && (
                                    <button
                                        type="button"
                                        onClick={handleApproveAll}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '7px 12px',
                                            fontSize: 12,
                                            fontWeight: 650,
                                            borderRadius: 8,
                                            border: '1px solid rgba(34, 197, 94, 0.45)',
                                            background: 'rgba(34, 197, 94, 0.14)',
                                            color: '#4ade80',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <Check size={14} />
                                        Approve all ({pendingCount})
                                    </button>
                                )}
                            </>
                        );
                    })()}
                </div>



                <div style={{
                    display: 'flex', flexDirection: 'column', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)', position: 'relative'
                }}>
                    <div className="chat-toolbar-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'nowrap', gap: '6px', padding: '6px 10px', background: 'rgba(0,0,0,0.2)', borderTopLeftRadius: 'var(--radius-md)', borderTopRightRadius: 'var(--radius-md)', borderBottom: '1px solid var(--border-color)', position: 'relative', zIndex: 200 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                            {/* Role selector */}
                            <div style={{ position: 'relative', zIndex: 100 }}>
                                <button
                                    onClick={() => { setShowRoleMenu(!showRoleMenu); setShowModelMenu(false); setShowShellMenu(false); }}
                                    style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: 500, color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '3px 6px', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                >
                                    <span className="toolbar-text" style={{ maxWidth: '65px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{role}</span> <ChevronDown size={11} />
                                </button>
                                {showRoleMenu && (
                                    <div style={{ position: 'absolute', bottom: '100%', left: 0, marginBottom: '8px', zIndex: 1000, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '4px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '120px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>
                                        {availableRoles.map(r => (
                                            <button key={r} onClick={() => { setRole(r); setShowRoleMenu(false); }} style={{ padding: '6px 8px', textAlign: 'left', fontSize: '12px', borderRadius: '4px', background: role === r ? 'var(--bg-tertiary)' : 'transparent', color: role === r ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                                                {r}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>



                            {/* Permissions selector */}
                            <div style={{ position: 'relative', zIndex: 100 }}>
                                <button
                                    onClick={() => { setSystemAccess(!systemAccess); }}
                                    style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: 500, color: systemAccess ? 'var(--danger)' : 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '3px 6px', borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                    title={systemAccess ? "Full System Access (Dangerous)" : "Workspace Only (Safe)"}
                                >
                                    {systemAccess ? <ShieldAlert size={11} /> : <Shield size={11} />}
                                    <span className="toolbar-text" style={{ whiteSpace: 'nowrap' }}>{systemAccess ? "System" : "Workspace"}</span>
                                </button>
                            </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: '4px' }}>
                            {/* Running processes (global) — inline in the toolbar */}
                            {(() => {
                                const lastMsg = messages[messages.length - 1];
                                const lastCalls = getMsgToolCalls(lastMsg);
                                const commandTools = lastCalls.filter(t => t.function && ['run_terminal_command', 'run_command', 'shell', 'manage_running_tasks', 'manage_background_tasks', 'manage_task'].includes(t.function.name));
                                const fileTools = lastCalls.filter(t => t.function && FILE_WRITE_TOOLS.includes(t.function.name));
                                const pendingNames = [
                                    ...fileTools.map((t) => {
                                        try {
                                            const args = typeof t.function.arguments === 'string' ? JSON.parse(t.function.arguments) : t.function.arguments;
                                            return String(args?.TargetFile || args?.path || '').split(/[/\\]/).pop();
                                        } catch (_) { return ''; }
                                    }).filter(Boolean),
                                    ...cursorPendingWrites.map((pw) => String(pw.path || '').split(/[/\\]/).pop()).filter(Boolean),
                                ];
                                const uniqueFiles = [...new Set(pendingNames.filter(Boolean))];
                                let aiStatusText = 'AI is processing…';
                                if (commandTools.length > 0) aiStatusText = 'Executing commands…';
                                else if (uniqueFiles.length > 0) aiStatusText = 'Editing files…';
                                return (
                                    <GlobalTaskDock 
                                        inline 
                                        currentChatId={chatId}
                                        aiLoading={loading}
                                        aiStatusText={aiStatusText}
                                        aiFileNames={uniqueFiles}
                                        onStopAi={handleStop}
                                    />
                                );
                            })()}
                            
                            <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', overflow: 'visible', transition: 'all 0.2s ease' }}>
                                <div style={{ position: 'relative' }}>
                                    <button
                                        onClick={() => { setShowShellMenu(!showShellMenu); setShowToolConfig(false); setShowRoleMenu(false); setShowModelMenu(false); setShowAdvancedMenu(false); }}
                                        style={{ padding: '6px 8px', background: 'transparent', color: terminalShell !== 'default' ? 'var(--accent-primary)' : 'var(--text-secondary)', border: 'none', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', outline: 'none' }}
                                        title={`Terminal Shell: ${getTerminalShellLabel(terminalShell)}`}
                                    >
                                        <Terminal size={14} />
                                        <span style={{ fontSize: '9px', fontWeight: 'bold', color: terminalShell === 'default' ? 'var(--text-muted)' : 'inherit' }}>
                                            {terminalShell === 'default' ? 'SYS' : terminalShell === 'powershell' ? 'PS' : terminalShell === 'cmd' ? 'CMD' : terminalShell === 'wsl' ? 'WSL' : terminalShell === 'bash' ? 'BASH' : terminalShell === 'gitbash' ? 'GIT' : 'SYS'}
                                        </span>
                                    </button>
                                    {showShellMenu && (
                                        <div style={{ position: 'absolute', bottom: '100%', left: 0, marginBottom: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '6px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '180px', boxShadow: '0 4px 16px rgba(0,0,0,0.8)', zIndex: 9999 }}>
                                            <div style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', padding: '4px 8px 6px' }}>Agent shell</div>
                                            {TERMINAL_SHELL_OPTIONS.map(opt => (
                                                <button
                                                    key={opt.id}
                                                    onClick={() => handleTerminalShellChange(opt.id)}
                                                    style={{
                                                        padding: '6px 8px', textAlign: 'left', fontSize: '12px', borderRadius: '4px',
                                                        background: terminalShell === opt.id ? 'var(--bg-tertiary)' : 'transparent',
                                                        color: terminalShell === opt.id ? 'var(--accent-primary)' : 'var(--text-primary)',
                                                        border: 'none', cursor: 'pointer'
                                                    }}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div style={{ position: 'relative' }}>
                                    <button
                                        onClick={() => { setShowAdvancedMenu(!showAdvancedMenu); setShowShellMenu(false); setShowToolConfig(false); }}
                                        style={{ padding: '6px 8px', background: 'transparent', color: 'var(--text-secondary)', border: 'none', borderLeft: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', outline: 'none' }}
                                        title="Advanced Tools"
                                    >
                                        <Settings size={14} />
                                        <ChevronRight size={12} style={{ transform: showAdvancedMenu ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                                    </button>

                                    {showAdvancedMenu && (
                                        <div style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '6px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '160px', boxShadow: '0 4px 16px rgba(0,0,0,0.8)', zIndex: 9999 }}>
                                            <div style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', padding: '4px 8px 6px' }}>Advanced Tools</div>
                                            <button 
                                                onClick={() => {
                                                    if (allowedTools.includes('search_web')) {
                                                        setAllowedTools(allowedTools.filter(t => t !== 'search_web'));
                                                    } else {
                                                        setAllowedTools([...allowedTools, 'search_web']);
                                                    }
                                                }}
                                                style={{ 
                                                    padding: '8px 10px', borderRadius: '4px', 
                                                    background: allowedTools.includes('search_web') ? 'var(--bg-tertiary)' : 'transparent', 
                                                    color: allowedTools.includes('search_web') ? 'var(--accent-primary)' : 'var(--text-primary)',
                                                    border: 'none', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px'
                                                }}
                                            >
                                                <Globe size={14} /> Web Search
                                            </button>
                                            <button
                                                onClick={async () => {
                                                    setShowAdvancedMenu(false);
                                                    const targetIp = prompt('Enter TryHackMe Target IP:', '10.112.179.56');
                                                    if (!targetIp) return;
                                                    try {
                                                        setLoading(true);
                                                        const res = await fetch('http://localhost:3001/api/ctf/solve-basic-pentesting', {
                                                            method: 'POST',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({ targetIp })
                                                        });
                                                        const data = await res.json();
                                                        alert(`CTF Execution Completed!\n\nTarget: ${data.targetIp}\nFlag: ${data.flag}\n\nNotebook writeup updated successfully!`);
                                                    } catch(err) {
                                                        alert(`Error running CTF Solver: ${err.message}`);
                                                    } finally {
                                                        setLoading(false);
                                                    }
                                                }}
                                                style={{ 
                                                    padding: '6px 10px', borderRadius: '6px', 
                                                    background: 'rgba(239, 68, 68, 0.15)', 
                                                    color: '#f87171',
                                                    border: '1px solid rgba(239, 68, 68, 0.3)', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 'bold'
                                                }}
                                            >
                                                <img src="/pwnd_button.png" alt="PWND" style={{ height: '24px', width: 'auto', objectFit: 'contain', borderRadius: '4px' }} /> 1-Click CTF Solver
                                            </button>
                                            <button 
                                                onClick={() => setShowToolConfig(!showToolConfig)}
                                                style={{ 
                                                    padding: '8px 10px', borderRadius: '4px', 
                                                    background: enableTools ? 'var(--bg-tertiary)' : 'transparent', 
                                                    color: enableTools ? 'var(--accent-primary)' : 'var(--text-primary)',
                                                    border: 'none', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px'
                                                }}
                                            >
                                                <Wrench size={14} />
                                                Configure Tools
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {showToolConfig && (
                                <div style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '200px', boxShadow: '0 4px 16px rgba(0,0,0,0.8)', zIndex: 9999 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px', marginBottom: '4px' }}>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 600, color: enableTools ? 'var(--success)' : 'var(--text-secondary)', cursor: 'pointer' }}>
                                            <input 
                                                type="checkbox" 
                                                checked={enableTools}
                                                onChange={() => setEnableTools(!enableTools)}
                                                style={{ accentColor: 'var(--success)' }}
                                            />
                                            Enable Tools
                                        </label>
                                        <button onClick={() => setShowToolConfig(false)} style={{ color: 'var(--text-muted)' }}><X size={14}/></button>
                                    </div>

                                    {/* Allowed Tools */}
                                    <div style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginTop: '4px' }}>Allowed Tools</div>
                                    {['search_web', 'read_file', 'write_file', 'create_folder', 'move_file', 'run_terminal_command', 'list_files', 'delete_file'].map(t => (
                                        <label key={t} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                            <input 
                                                type="checkbox" 
                                                checked={allowedTools.includes(t)}
                                                onChange={(e) => {
                                                    if (e.target.checked) setAllowedTools([...allowedTools, t]);
                                                    else setAllowedTools(allowedTools.filter(x => x !== t));
                                                }}
                                                style={{ accentColor: 'var(--accent-primary)' }}
                                            />
                                            {t.replace(/_/g, ' ')}
                                        </label>
                                    ))}

                                    {/* Divider */}
                                    <div style={{ height: '1px', background: 'var(--border-color)', margin: '4px 0' }} />

                                    {/* Execution Options */}
                                    <div style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px' }}>Execution</div>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: autoApprove ? 'var(--success)' : 'var(--text-secondary)', cursor: 'pointer' }}>
                                        <input 
                                            type="checkbox" 
                                            checked={autoApprove}
                                            onChange={() => setAutoApprove(!autoApprove)}
                                            style={{ accentColor: 'var(--success)' }}
                                        />
                                        Auto approve כלים (לא כולל הרצות מערכת)
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: autoApproveFiles ? 'var(--success)' : 'var(--text-secondary)', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={autoApproveFiles}
                                            onChange={() => {
                                                const next = !autoApproveFiles;
                                                setAutoApproveFiles(next);
                                                try { safeStorage.setItem('deus_auto_approve_files', next ? '1' : '0'); } catch (_) {}
                                            }}
                                            style={{ accentColor: 'var(--success)' }}
                                        />
                                        מאשר תמיד — שמירת קבצים אוטומטית (בלי שאלת אישור)
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: systemAccess ? 'var(--danger)' : 'var(--text-secondary)', cursor: 'pointer' }}>
                                        <input 
                                            type="checkbox" 
                                            checked={systemAccess}
                                            onChange={() => setSystemAccess(!systemAccess)}
                                            style={{ accentColor: 'var(--danger)' }}
                                        />
                                        Run with privileges
                                    </label>
                                    {systemAccess && (
                                        <div style={{ fontSize: '10px', color: 'var(--danger)', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '4px', padding: '6px 8px', lineHeight: '1.4' }}>
                                            ⚠️ Commands will run with full system access outside the workspace sandbox.
                                        </div>
                                    )}
                                </div>
                            )}
                            {loading ? (
                                <button
                                    onClick={handleStop}
                                    style={{
                                        padding: '6px', background: 'var(--danger)',
                                        color: 'white', borderRadius: 'var(--radius-sm)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        width: '28px', height: '28px'
                                    }}
                                    title="Stop Generation"
                                >
                                    <Square size={16} fill="currentColor" />
                                </button>
                            ) : (
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        style={{
                                            padding: '6px', background: 'transparent',
                                            color: 'var(--text-secondary)',
                                            borderRadius: 'var(--radius-sm)',
                                            border: '1px solid var(--border-color)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            width: '28px', height: '28px', transition: 'all 0.2s ease'
                                        }}
                                        title="Attach files"
                                    >
                                        <Paperclip size={16} />
                                    </button>
                                    <button
                                        onClick={generateIdea}
                                        disabled={ideaLoading}
                                        style={{
                                            padding: '6px', background: 'transparent',
                                            color: 'var(--text-secondary)',
                                            borderRadius: 'var(--radius-sm)',
                                            border: '1px solid var(--border-color)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            width: '28px', height: '28px', transition: 'all 0.2s ease'
                                        }}
                                        title={ideaLoading ? 'Generating idea…' : 'AI idea prompt'}
                                    >
                                        {ideaLoading ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={16} />}
                                    </button>
                                    <button
                                        onClick={handleSend}
                                        disabled={!input.trim() && attachments.length === 0}
                                        style={{
                                            padding: '6px', background: (input.trim() || attachments.length) ? 'var(--accent-primary)' : 'transparent',
                                            color: (input.trim() || attachments.length) ? 'var(--bg-primary)' : 'var(--text-muted)',
                                            borderRadius: 'var(--radius-sm)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            width: '28px', height: '28px', transition: 'all 0.2s ease'
                                        }}
                                    >
                                        <Send size={16} />
                                    </button>
                                </div>
                            )}
                            <input
                                ref={fileInputRef}
                                type="file"
                                multiple
                                onChange={(e) => { handleFilesSelected(e.target.files); e.target.value = ''; }}
                                style={{ display: 'none' }}
                            />
                        </div>
                    </div>
                    {attachments.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '8px 12px 0' }}>
                            {attachments.map((a, i) => (
                                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '4px 6px', maxWidth: '180px' }}>
                                    {a.isImage && a.dataUrl
                                        ? <img src={a.dataUrl} alt={a.name} style={{ width: 24, height: 24, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
                                        : <FileText size={14} style={{ flexShrink: 0, color: 'var(--text-secondary)' }} />}
                                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={a.name}>{a.name}</span>
                                    <button onClick={() => removeAttachment(i)} title="Remove" style={{ display: 'flex', color: 'var(--text-muted)', padding: 0, flexShrink: 0 }} onMouseOver={e => e.currentTarget.style.color = 'var(--danger)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}><X size={12} /></button>
                                </div>
                            ))}
                        </div>
                    )}
                    <ChatTextArea
                        value={input}
                        onChange={val => setInput(val)}
                        onEnter={val => handleSend(val)}
                        placeholder={
                            loading && messageQueue.length > 0
                                ? `${messageQueue.length} message(s) queued…`
                                : loading
                                    ? 'Type to queue another message…'
                                    : (chatId ? `Ask ${role}...` : 'Select or create a chat to start...')
                        }
                        style={{
                            flex: 1, background: 'transparent', border: 'none', color: 'var(--text-primary)',
                            padding: '10px 14px', outline: 'none', resize: 'none', minHeight: '48px',
                            maxHeight: '160px', overflowY: 'auto'
                        }}
                    />
                </div>
            </div>
        </div>
    );
};

export default ChatPanel;
