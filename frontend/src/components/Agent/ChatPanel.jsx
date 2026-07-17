import React, { useState, useEffect, useRef } from 'react';
import { Send, Cpu, User, Wrench, ChevronDown, ChevronRight, Clock, Loader, Copy, Trash2, Edit3, Check, X, RotateCcw, Square, Shield, ShieldAlert, Settings, Zap, Play, Globe, Image as ImageIcon, Code, AlignLeft, Video, Terminal, AlertTriangle, KeyRound, Timer, WifiOff, Boxes } from 'lucide-react';
import { safeStorage } from '../../utils/storage';
import { stripAnsi, formatTerminalDisplay, cleanToolResultInContent } from '../../utils/terminalDisplay';
import ChatProcessManager from './ChatProcessManager';
import PendingFileWriteCard from './PendingFileWriteCard';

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

const MAX_PREVIEW_STREAM_BYTES = 256 * 1024; // 256 KB

const FILE_WRITE_TOOLS = ['write_file', 'write_to_file', 'multi_replace_file_content', 'replace_file_content', 'write'];

/** System actions that always require user approval before running */
const SYSTEM_RUN_TOOLS = [
    'run_terminal_command', 'run_command', 'shell',
    'create_folder', 'delete_file', 'move_file',
    'manage_background_tasks', 'manage_task',
];

const getFileToolPath = (tool) => {
    if (!tool?.function) return null;
    try {
        const args = typeof tool.function.arguments === 'string'
            ? JSON.parse(tool.function.arguments || '{}')
            : (tool.function.arguments || {});
        return args.path || args.TargetFile || null;
    } catch (e) {
        return null;
    }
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
    const content = args.content || args.CodeContent || args.ReplacementContent || '';
    if (!targetPath) return;

    ensurePreviewFileOpen(targetPath, onOpenFile);
    dispatchPreviewStreaming(targetPath, content);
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
                    ...(t.isManual ? { isManual: true } : {})
                };
            });
        }
        return out;
    });
};

const getModelCapabilities = (m) => {
    if (!m) return [];
    const caps = [];
    const lower = m.toLowerCase();
    
    // Tools / Function Calling
    if (lower.includes('gpt-4') || lower.includes('claude-3') || lower.includes('gemini-1.5') || lower.includes('tool')) {
        caps.push({ label: 'Function Calling', icon: <Wrench size={10} /> });
    }
    // Web Search
    if (lower.includes('gpt-4') || lower.includes('gemini-1.5') || lower.includes('sonar') || lower.includes('online')) {
        caps.push({ label: 'Web Search', icon: <Globe size={10} /> });
    }
    // Vision / Image
    if (lower.includes('gpt-4o') || lower.includes('gemini-1.5') || lower.includes('claude-3-5') || lower.includes('vision') || lower.includes('dall-e')) {
        caps.push({ label: 'Vision', icon: <ImageIcon size={10} /> });
    }
    // Video Generation
    if (lower.includes('sora') || lower.includes('runway') || lower.includes('video')) {
        caps.push({ label: 'Video Gen', icon: <Video size={10} /> });
    }
    // Code specific
    if (lower.includes('coder') || lower.includes('deepseek') || lower.includes('claude-3-5') || lower.includes('gpt-4')) {
        caps.push({ label: 'Adv. Coding', icon: <Code size={10} /> });
    }
    
    if (caps.length === 0) {
        caps.push({ label: 'Text Generation', icon: <AlignLeft size={10} /> });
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

const ActionBar = ({ isUser, content, onCopy, onDelete, onEdit, onRewind }) => {
    const [copied, setCopied] = useState(false);
    const handleCopy = () => {
        navigator.clipboard.writeText(content);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
        if (onCopy) onCopy();
    };
    const btnStyle = { padding: '4px', color: 'var(--text-muted)', background: 'transparent', borderRadius: '4px', display: 'flex', alignItems: 'center', transition: 'all 0.15s', opacity: 1 };
    return (
        <div style={{ display: 'flex', gap: '4px', opacity: 0, transition: 'opacity 0.15s', position: 'absolute', top: isUser ? '-14px' : '-8px', [isUser ? 'right' : 'right']: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '2px 4px', boxShadow: '0 4px 12px rgba(0,0,0,0.4)', zIndex: 20 }} className="msg-actions">
            <button onClick={handleCopy} style={btnStyle} title="Copy" onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}>{copied ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}</button>
            {isUser && onEdit && <button onClick={onEdit} style={btnStyle} title="Edit" onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}><Edit3 size={12} /></button>}
            {onRewind && <button onClick={onRewind} style={btnStyle} title="Rewind to here" onMouseOver={e => e.currentTarget.style.color = 'var(--text-primary)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}><RotateCcw size={12} /></button>}
            {onDelete && <button onClick={onDelete} style={btnStyle} title="Delete" onMouseOver={e => e.currentTarget.style.color = 'var(--danger)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-muted)'}><Trash2 size={12} /></button>}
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
    text = text.replace(/```(?:\w*\n)?([^\n`]+)\n```/g, '`$1`');
    text = text.replace(/ ▍$/g, '');
    text = text.replace(/\n{3,}/g, '\n\n');
    text = cleanToolResultInContent(text);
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

const deriveErrorInfoFromText = (text) => {
    const t = (text || '').toLowerCase();
    if (t.includes('quota') || t.includes('rate limit') || t.includes('429') || t.includes('resource_exhausted') || t.includes('usage limit')) {
        return { kind: 'quota', title: 'Usage limit reached', detail: 'The AI provider rejected the request because you hit your quota or rate limit.', hint: 'Wait a bit and retry, switch model/provider, or upgrade your plan.' };
    }
    if (t.includes('api key') || t.includes('unauthorized') || t.includes('401') || t.includes('403')) {
        return { kind: 'auth', title: 'Invalid or missing API key', detail: 'The provider could not authenticate the request.', hint: 'Check your API key in Settings.' };
    }
    return { kind: 'error', title: 'Something went wrong', detail: text || 'An unexpected error occurred.', hint: '' };
};

const ErrorCard = ({ info, fallbackText, onRetry }) => {
    const data = info || deriveErrorInfoFromText(fallbackText);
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

const MessageBubble = ({ msg, idx, liveToolOutput, toolStatuses, onDelete, onEdit, onRewind, onToolAction, onApproveAll, onOpenFile, onRetry, chatId }) => {
    const [editing, setEditing] = useState(false);
    const [editText, setEditText] = useState(msg.content);
    const [showRunMenuId, setShowRunMenuId] = useState(null);

    const isUser = msg.role === 'user';
    const isSystem = msg.role === 'system';

    const handleSaveEdit = () => {
        onEdit(idx, editText);
        setEditing(false);
    };

    const parsed = parseContent(msg.content);

    return (
        <div
            style={{ display: 'flex', gap: '12px', flexDirection: isUser ? 'row-reverse' : 'row', position: 'relative' }}
            className="msg-row"
        >
            <div style={{
                width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                background: isUser ? 'var(--text-primary)' : (isSystem ? 'var(--warning)' : 'var(--bg-tertiary)'),
                display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
                {isUser ? <User size={14} color="var(--bg-primary)" /> : (isSystem ? <Wrench size={14} color="var(--bg-primary)" /> : <Cpu size={14} />)}
            </div>

            <div style={{
                color: 'var(--text-primary)',
                padding: isUser ? '10px 14px' : '4px 0',
                background: isUser ? 'var(--bg-tertiary)' : 'transparent',
                borderRadius: 'var(--radius-md)', fontSize: '14px',
                lineHeight: '1.6', wordBreak: 'break-word', maxWidth: '85%',
                display: 'flex', flexDirection: 'column', gap: '6px',
                position: 'relative'
            }}>
                {/* Hover action bar */}
                <ActionBar
                    isUser={isUser}
                    content={msg.content}
                    onDelete={() => onDelete(idx)}
                    onEdit={isUser ? () => { setEditing(true); setEditText(msg.content); } : null}
                    onRewind={() => onRewind(idx)}
                />

                {/* Response time badge */}
                {msg.responseTime && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: 'var(--text-muted)' }}>
                        <Clock size={10} /> {msg.responseTime}s
                    </div>
                )}

                {/* Tool calls expandable */}
                {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                        {msg.toolCalls.map((t, i) => {
                            const func = t?.function || {};
                            let args = {};
                            try { 
                                const parsed = typeof func.arguments === 'string' ? JSON.parse(func.arguments) : func.arguments; 
                                if (parsed) args = parsed;
                            } catch(e) {}
                            
                            let title = func.name || 'unknown_tool';
                            let details = '';
                            let isTerminal = false;
                            let isBackground = false;

                            const isFileWriteTool = FILE_WRITE_TOOLS.includes(func.name || title);
                            if (isFileWriteTool) {
                                const path = args.TargetFile || args.path;
                                title = (msg.pendingApproval && t.userAction !== 'approved') ? `📝 Pending file: ${path || 'unknown'}` : `📝 Saved file: ${path || 'unknown'}`;
                                
                                if (t.diff && Array.isArray(t.diff)) {
                                    details = t.diff;
                                } else {
                                    if (title === 'replace_file_content' || title === 'multi_replace_file_content') {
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
                                }
                                
                            } else if (title === 'run_terminal_command' || title === 'run_command') {
                                isBackground = !!args.is_background;
                                if (isBackground) {
                                    title = (msg.pendingApproval && t.userAction !== 'approved') ? `⚙️ Will start background task: ${args.command || args.CommandLine || 'unknown'}` : `⚙️ Started background task: ${args.command || args.CommandLine || 'unknown'}`;
                                } else {
                                    title = (msg.pendingApproval && !t.userAction) ? `⚙️ Approve command: ${args.command || args.CommandLine || 'unknown'}` : `⚙️ Ran command: ${args.command || args.CommandLine || 'unknown'}`;
                                }
                                args.command = args.command || args.CommandLine;
                                const liveOut = liveToolOutput?.[t.id];
                                details = (msg.pendingApproval && !t.userAction) ? `Awaiting approval to run:\n$ ${args.command}` : (liveOut || t.result || 'No output.');
                                isTerminal = true;
                            } else if (title === 'manage_background_tasks' || title === 'manage_task') {
                                title = (msg.pendingApproval && t.userAction !== 'approved') ? `🔧 Will manage tasks: ${args.action || args.Action}` : `🔧 Managed tasks: ${args.action || args.Action}`;
                                details = (msg.pendingApproval && !t.userAction) ? 'Waiting for approval...' : (t.result || 'No output.');
                            } else if (title === 'create_folder') {
                                args.command = `mkdir "${args.path}"`;
                                title = (msg.pendingApproval && t.userAction !== 'approved') ? `⚙️ Will run: ${args.command}` : `⚙️ Ran command: ${args.command}`;
                                details = (msg.pendingApproval && !t.userAction) ? 'Waiting for approval...' : (t.result || 'Folder created.');
                                isTerminal = true;
                            } else if (title === 'delete_file') {
                                args.command = `rm -rf "${args.path}"`;
                                title = (msg.pendingApproval && t.userAction !== 'approved') ? `⚙️ Will run: ${args.command}` : `⚙️ Ran command: ${args.command}`;
                                details = (msg.pendingApproval && !t.userAction) ? 'Waiting for approval...' : (t.result || 'File deleted.');
                                isTerminal = true;
                            } else if (title === 'list_files') {
                                args.command = `ls -la "${args.path || '.'}"`;
                                title = (msg.pendingApproval && t.userAction !== 'approved') ? `⚙️ Will run: ${args.command}` : `⚙️ Ran command: ${args.command}`;
                                details = (msg.pendingApproval && !t.userAction) ? 'Waiting for approval...' : (t.result || 'No output.');
                                isTerminal = true;
                            } else if (title === 'move_file') {
                                args.command = `mv "${args.source}" "${args.destination}"`;
                                title = (msg.pendingApproval && t.userAction !== 'approved') ? `⚙️ Will run: ${args.command}` : `⚙️ Ran command: ${args.command}`;
                                details = (msg.pendingApproval && !t.userAction) ? 'Waiting for approval...' : (t.result || 'File moved.');
                                isTerminal = true;
                            } else {
                                title = (msg.pendingApproval && t.userAction !== 'approved') ? `🔧 Will use tool: ${title}` : `🔧 Used tool: ${title}`;
                                details = JSON.stringify(args, null, 2);
                            }
                            
                            // Safety check for details rendering
                            if (details && typeof details === 'object' && !Array.isArray(details)) {
                                try { details = JSON.stringify(details, null, 2); } catch(e) { details = 'Object'; }
                            }

                            const toolStatus = toolStatuses?.[t.id] || t.status;
                            const isRunning = toolStatus === 'running' || (liveToolOutput?.[t.id] && toolStatus !== 'completed');
                            const isCompleted = toolStatus === 'completed';

                            return (
                                <details open={msg.pendingApproval || isRunning || !!liveToolOutput?.[t.id]} key={i} style={{ borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-tertiary)' }}>
                                    <summary style={{ padding: '6px 10px', fontSize: '11px', color: (t.userAction === 'rejected' ? 'var(--danger)' : 'var(--warning)'), fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', outline: 'none' }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            {isRunning && <Loader size={10} style={{ animation: 'spin 1.5s linear infinite' }} />}
                                            {title}
                                        </span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            {isCompleted && <span style={{ color: 'var(--success)', fontSize: '10px' }}><Check size={10} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Done</span>}
                                            {t.userAction === 'approved' && !isCompleted && <span style={{ color: 'var(--success)', fontSize: '10px' }}><Check size={10} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Approved</span>}
                                            {t.userAction === 'rejected' && <span style={{ color: 'var(--danger)', fontSize: '10px' }}><X size={10} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Rejected</span>}
                                        </span>
                                    </summary>
                                    {isTerminal ? (
                                        isBackground ? (
                                            <div style={{ padding: '12px', background: 'var(--bg-tertiary)', borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--success)' }}>
                                                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)' }} />
                                                    <span style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>Background Task</span>
                                                </div>
                                                <div style={{ fontSize: '12px', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>$ {args.command}</div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'pre-wrap', tabSize: 4, MozTabSize: 4 }}>
                                                    {typeof details === 'string' ? formatTerminalToolDetails(details) : details}
                                                </div>
                                            </div>
                                        ) : (
                                            <div style={{ padding: '0', background: 'var(--bg-tertiary)' }}>
                                                <div style={{ padding: '8px 12px', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <div style={{ display: 'flex', gap: '6px' }}>
                                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--danger)' }} />
                                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--warning)' }} />
                                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--success)' }} />
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        {!isCompleted && !msg.pendingApproval && (
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    fetch(`http://localhost:3001/api/chat/stop-tool`, {
                                                                        method: 'POST',
                                                                        headers: { 'Content-Type': 'application/json' },
                                                                        body: JSON.stringify({ toolCallId: t.id })
                                                                    }).catch(() => {});
                                                                }}
                                                                style={{ background: 'rgba(239, 68, 68, 0.2)', border: '1px solid var(--danger)', color: 'var(--danger)', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                                            >
                                                                <Square size={10} fill="currentColor" />
                                                                Stop
                                                            </button>
                                                        )}
                                                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', marginRight: '4px' }}>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    window.dispatchEvent(new CustomEvent('open-terminal'));
                                                                    setTimeout(() => {
                                                                        window.dispatchEvent(new CustomEvent('send-terminal-command', { detail: { command: args.command } }));
                                                                    }, 100);
                                                                }}
                                                                title="Run manually in terminal"
                                                                style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', padding: '2px 8px', borderRadius: '4px 0 0 4px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px' }}
                                                            >
                                                                Run Manually
                                                            </button>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setShowRunMenuId(showRunMenuId === i ? null : i);
                                                                }}
                                                                style={{ background: 'transparent', border: '1px solid var(--border-color)', borderLeft: 'none', color: 'var(--text-secondary)', padding: '2px 4px', borderRadius: '0 4px 4px 0', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                                            >
                                                                <ChevronDown size={10} />
                                                            </button>
                                                            {showRunMenuId === i && (
                                                                <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: '4px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '4px', zIndex: 1000, display: 'flex', flexDirection: 'column', minWidth: '100px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>
                                                                    {['powershell', 'cmd', 'wsl', 'bash'].map(s => (
                                                                        <button key={s} onClick={(e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('open-terminal-shell', { detail: { shell: s } })); setTimeout(() => window.dispatchEvent(new CustomEvent('send-terminal-command', { detail: { command: args.command }})), 150); setShowRunMenuId(null); }} style={{ padding: '6px 10px', textAlign: 'left', fontSize: '10px', color: 'var(--text-secondary)', background: 'transparent', border: 'none', borderBottom: '1px solid var(--border-color)', cursor: 'pointer', textTransform: 'capitalize' }}>
                                                                            {s}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                        <span 
                                                            onClick={(e) => { e.stopPropagation(); openTerminalForTool(t.id); }}
                                                            style={{ fontSize: '11px', color: 'var(--accent-primary)', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.5px', cursor: 'pointer', textDecoration: 'underline' }}
                                                            title="Open live terminal output"
                                                        >
                                                            {isRunning ? 'Live Terminal ↗' : 'Terminal Output ↗'}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div 
                                                    onClick={() => openTerminalForTool(t.id)}
                                                    style={{ padding: '12px', maxHeight: '300px', overflowY: 'auto', overflowX: 'auto', fontSize: '12px', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word', tabSize: 4, MozTabSize: 4, cursor: 'pointer' }}
                                                    title="Click to open live terminal"
                                                >
                                                    <div style={{ color: 'var(--text-muted)', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                        <span>$ {args.command}</span>
                                                        {isRunning && <span style={{ fontSize: '10px', color: 'var(--accent-primary)' }}>● live</span>}
                                                    </div>
                                                <div style={{ marginTop: '4px' }}>
                                                    {(() => {
                                                        const liveText = (liveToolOutput && typeof liveToolOutput[t.id] === 'string') ? liveToolOutput[t.id] : details;
                                                        return formatTerminalToolDetails(liveText);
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
                                    {msg.pendingApproval && !t.userAction && (
                                        isFileWriteTool ? (
                                            <PendingFileWriteCard
                                                pendingId={t.pendingWriteId || t.id}
                                                filePath={args.TargetFile || args.path || 'file'}
                                                initialContent={args.content ?? args.fileText ?? args.CodeContent ?? ''}
                                                chatId={chatId}
                                                onApproved={(finalContent) => onToolAction(idx, i, 'approved', { finalContent, alreadyCommitted: true })}
                                                onRejected={() => onToolAction(idx, i, 'rejected', { alreadyCommitted: true })}
                                            />
                                        ) : (
                                        <div style={{ padding: '8px 10px', background: 'rgba(250, 204, 21, 0.08)', borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '6px' }} dir="rtl">
                                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                                {isTerminal
                                                    ? 'ממתין לאישור להרצה במערכת. לא ירוץ בלי שתאשר.'
                                                    : 'ממתין לאישור לפעולה במערכת. לא יבוצע בלי שתאשר.'}
                                            </div>
                                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', width: '100%' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => onToolAction(idx, i, 'approved', { scope: 'once' })}
                                                    style={{ flex: '1 1 120px', minWidth: 0, padding: '7px 8px', background: 'rgba(39, 201, 63, 0.15)', color: 'var(--success)', borderRadius: '6px', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', border: '1px solid rgba(39, 201, 63, 0.35)', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                                >
                                                    <Check size={12} /> אישור חד פעמי
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onApproveAll?.(idx)}
                                                    style={{ flex: '1 1 120px', minWidth: 0, padding: '7px 8px', background: 'rgba(59, 130, 246, 0.15)', color: '#93c5fd', borderRadius: '6px', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', border: '1px solid rgba(59, 130, 246, 0.35)', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                                >
                                                    <Check size={12} /> אישור על הכל
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onToolAction(idx, i, 'rejected')}
                                                    style={{ flex: '1 1 90px', minWidth: 0, padding: '7px 8px', background: 'transparent', border: '1px solid rgba(239, 68, 68, 0.35)', color: 'var(--danger)', borderRadius: '6px', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                                >
                                                    <X size={12} /> סירוב
                                                </button>
                                            </div>
                                        </div>
                                        )
                                    )}
                                </details>
                            );
                        })}

                    </div>
                )}
                
                {/* Thinking Process */}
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
                        <ErrorCard info={msg.errorInfo} fallbackText={parsed.actualContent} onRetry={onRetry ? () => onRetry(idx) : null} />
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
                                    code({node, inline, className, children, ...props}) {
                                        const text = String(children).replace(/\n$/, '');
                                        const match = /language-(\w+)/.exec(className || '');
                                        const lang = match ? match[1] : '';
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
            </div>
        </div>
    );
};

const ChatPanel = ({ chatId, onChatCreated, onOpenFile, activeFile, openFiles }) => {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [messageQueue, setMessageQueue] = useState([]);
    const [role, setRole] = useState('Coder');
    const [model, setModel] = useState('llama3');
    const [enableTools, setEnableTools] = useState(true);
    const [autoApprove, setAutoApprove] = useState(false);
    const [showToolConfig, setShowToolConfig] = useState(false);
    const [allowedTools, setAllowedTools] = useState(['read_file', 'write_file', 'create_folder', 'move_file', 'run_terminal_command', 'list_files', 'delete_file']);
    const [systemAccess, setSystemAccess] = useState(true);
    const [showRoleMenu, setShowRoleMenu] = useState(false);
    const [showModelMenu, setShowModelMenu] = useState(false);
    const [showShellMenu, setShowShellMenu] = useState(false);
    const [terminalShell, setTerminalShell] = useState(() => safeStorage.getItem(TERMINAL_SHELL_STORAGE_KEY) || 'default');
    const [availableModels, setAvailableModels] = useState([]);
    const [provider, setProvider] = useState('ollama');
    const [availableRoles, setAvailableRoles] = useState(['Planner', 'Coder', 'Reviewer']);
    const [elapsed, setElapsed] = useState(0);
    const [liveToolOutput, setLiveToolOutput] = useState({});
    const [toolStatuses, setToolStatuses] = useState({});
    const [cursorPendingWrites, setCursorPendingWrites] = useState([]);
    const messagesEndRef = useRef(null);
    const timerRef = useRef(null);
    const abortControllerRef = useRef(null);
    const generationChatIdRef = useRef(null);
    const isTimeoutAbortRef = useRef(false);
    const chatIdRef = useRef(chatId);
    const STREAM_TIMEOUT_MS = 5 * 60 * 1000;

    useEffect(() => { chatIdRef.current = chatId; }, [chatId]);

    useEffect(() => {
        const ws = new WebSocket('ws://localhost:3001/api/task-events');
        ws.onmessage = (e) => {
            try {
                const data = JSON.parse(e.data);
                if (data.type === 'tool-output' && data.payload.toolCallId) {
                    setLiveToolOutput(prev => ({
                        ...prev,
                        [data.payload.toolCallId]: (prev[data.payload.toolCallId] || '') + data.payload.output
                    }));
                    setToolStatuses(prev => ({ ...prev, [data.payload.toolCallId]: 'running' }));
                } else if (data.type === 'tool-started' && data.payload.toolCallId) {
                    setLiveToolOutput(prev => ({
                        ...prev,
                        [data.payload.toolCallId]: ''
                    }));
                    setToolStatuses(prev => ({ ...prev, [data.payload.toolCallId]: 'running' }));
                    window.dispatchEvent(new CustomEvent('open-terminal', { detail: { expand: false, toolCallId: data.payload.toolCallId } }));
                } else if (data.type === 'tool-stopped' && data.payload.toolCallId) {
                    setToolStatuses(prev => ({ ...prev, [data.payload.toolCallId]: 'completed' }));
                } else if (data.type === 'pending-write' && data.payload) {
                    const pw = data.payload;
                    const activeChat = chatIdRef.current;
                    if (pw.chatId && activeChat && String(pw.chatId) !== String(activeChat)) return;
                    setCursorPendingWrites(prev => {
                        const idx = prev.findIndex(x => x.id === pw.id);
                        if (idx >= 0) {
                            const next = [...prev];
                            next[idx] = { ...next[idx], ...pw };
                            return next;
                        }
                        return [...prev, pw];
                    });
                } else if (data.type === 'pending-write-resolved' && data.payload?.id) {
                    setCursorPendingWrites(prev => prev.filter(x => x.id !== data.payload.id));
                }
            } catch(e) {}
        };
        return () => ws.close();
    }, []);

    useEffect(() => {
        // Prefer keys/provider chosen on the landing page (same browser localStorage).
        const storedProvider = localStorage.getItem('deus_ai_provider');
        const storedModel = localStorage.getItem('deus_ai_model');
        if (storedProvider) setProvider(storedProvider);
        if (storedModel) setModel(storedModel);

        fetch('http://localhost:3001/api/config')
            .then(res => res.json())
            .then(data => {
                if (!storedModel && data.defaultModel) setModel(data.defaultModel);
                if (!storedProvider && data.provider) setProvider(data.provider);
                if (data.roles && Array.isArray(data.roles) && data.roles.length > 0) {
                    setAvailableRoles(data.roles.map(r => r.name));
                }
            })
            .catch(console.error);

        fetch('http://localhost:3001/api/ollama/models')
            .then(res => res.json())
            .then(data => setAvailableModels(Array.isArray(data) ? data : []))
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

    const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    useEffect(() => { scrollToBottom(); }, [messages, loading]);
    
    const saveModelToConfig = async (newModel) => {
        try {
            await fetch('http://localhost:3001/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ defaultModel: newModel })
            });
            safeStorage.setItem('deus_ai_model', newModel);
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

    const handleRewind = (idx) => {
        if (!window.confirm('Rewind conversation to this message? All messages after this will be removed.')) return;
        const rewound = messages.slice(0, idx + 1);
        setMessages(rewound);
        saveMessages(rewound);
    };

    const handleRetry = (idx) => {
        // Drop the error message (and anything after it) and re-run from the prior history.
        const trimmed = messages.slice(0, idx);
        if (trimmed.length === 0) return;
        setMessages(trimmed);
        triggerGeneration(trimmed, chatId);
    };

    const handleStop = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
    };

    const triggerGeneration = async (msgsArray, targetChatId, executingTools = false) => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        abortControllerRef.current = new AbortController();
        isTimeoutAbortRef.current = false;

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
                signal: abortControllerRef.current.signal
            });
            window.dispatchEvent(new CustomEvent('chat-history-changed'));
        } catch(e) { 
            if (e.name === 'AbortError') {
                setLoading(false);
                window.dispatchEvent(new CustomEvent('ai-thinking', { detail: false }));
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
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        }, STREAM_TIMEOUT_MS);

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
                    provider,
                    apiKeys: {
                        openai: localStorage.getItem('deus_api_key_openai') || '',
                        anthropic: localStorage.getItem('deus_api_key_anthropic') || '',
                        gemini: localStorage.getItem('deus_api_key_gemini') || '',
                        deepseek: localStorage.getItem('deus_api_key_deepseek') || '',
                        cursor: localStorage.getItem('deus_api_key_cursor') || '',
                        groq: localStorage.getItem('deus_api_key_groq') || '',
                    },
                    role,
                    enableTools: provider === 'cursor' ? false : enableTools,
                    allowedTools,
                    permissions: systemAccess ? 'system' : 'workspace',
                    autoApprove,
                    executingTools,
                    stream: true,
                    terminalShell,
                    activeFile: activeFile?.path || null,
                    openFiles: (openFiles || []).map(f => f.path),
                }),
                signal: abortControllerRef.current.signal
            });

            if (response.status === 429) {
                const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
                clearInterval(timerRef.current);
                clearTimeout(streamTimeoutId);
                const errMsg = { role: 'system', content: `API Quota Exceeded (429 Too Many Requests). Please check your API limits or billing details.` };
                const finalMsgs = [...msgsArray, errMsg];
                setMessages(finalMsgs);
                await saveMessages(finalMsgs, targetChatId);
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
                return;
            }

            if (response.headers.get('content-type')?.includes('application/x-ndjson')) {
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let currentText = '';
                let streamFinished = false;
                
                let tempMsg = { role: 'assistant', content: '' };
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
                                const preview = parseStreamingToolPreview(parsed.tool);
                                if (preview) {
                                    ensurePreviewFileOpen(preview.path, onOpenFile);
                                    dispatchPreviewStreaming(preview.path, preview.content);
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
                                    finalMsgs = [...msgsArray, {
                                        role: 'assistant',
                                        content: errContent,
                                        responseTime: totalTime,
                                        isError: true,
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
                                
                                const assistantMsg = { ...parsed.message, responseTime: totalTime };
                                
                                if (assistantMsg.content && typeof assistantMsg.content === 'string') {
                                    assistantMsg.content = cleanAssistantDisplayContent(assistantMsg.content);
                                }
                                
                                if (parsed.message.tool_calls && parsed.message.tool_calls.length > 0) {
                                    assistantMsg.toolCalls = parsed.message.tool_calls;
                                    const needsApproval = parsed.message.tool_calls.some(t => t.result === undefined);
                                    const hasWebSearch = parsed.message.tool_calls.some(t => t.function?.name === 'search_web' && t.result === undefined);
                                    const hasFileWrite = parsed.message.tool_calls.some(t => FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined);
                                    const hasSystemRun = parsed.message.tool_calls.some(t => SYSTEM_RUN_TOOLS.includes(t.function?.name) && t.result === undefined);
                                    if ((!autoApprove || hasWebSearch || hasFileWrite || hasSystemRun) && needsApproval) {
                                        assistantMsg.pendingApproval = true;
                                    }
                                    parsed.message.tool_calls.forEach(t => {
                                        if (t.pendingWriteId || (FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined)) {
                                            t.pendingWriteId = t.pendingWriteId || t.id;
                                        }
                                    });
                                    parsed.message.tool_calls.forEach(t => {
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
                                        existing.toolCalls = assistantMsg.toolCalls;
                                        existing.tool_calls = assistantMsg.toolCalls;
                                    }
                                    if (assistantMsg.content) {
                                        const prior = cleanAssistantDisplayContent(existing.content || '');
                                        existing.content = prior.includes('[Executed Tool:')
                                            ? prior + (assistantMsg.content ? '\n' + assistantMsg.content : '')
                                            : (assistantMsg.content || prior);
                                    }
                                    existing.pendingApproval = false;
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
                                const hasFileWrite = parsed.message.tool_calls.some(t => FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined);
                                const hasSystemRun = parsed.message.tool_calls.some(t => SYSTEM_RUN_TOOLS.includes(t.function?.name) && t.result === undefined);
                                if ((!autoApprove || hasWebSearch || hasFileWrite || hasSystemRun) && parsed.message.tool_calls.some(t => t.result === undefined)) {
                                    assistantMsg.pendingApproval = true;
                                }
                                parsed.message.tool_calls.forEach(t => {
                                    if (FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined) {
                                        t.pendingWriteId = t.pendingWriteId || t.id;
                                    }
                                    openFilePreviewFromTool(t, onOpenFile);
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
                        const hasFileWrite = data.tool_calls.some(t => FILE_WRITE_TOOLS.includes(t.function?.name) && t.result === undefined);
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
            setMessages(prev => {
                const updated = [...prev];
                if (e.name === 'AbortError') {
                    if (isTimeoutAbortRef.current) {
                        updated.push({ role: 'system', content: 'Request timed out after 5 minutes. Please try again with a shorter prompt.' });
                    } else {
                        updated.push({ role: 'system', content: 'Generation stopped by user.' });
                    }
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
            abortControllerRef.current = null;

            setMessageQueue(queue => {
                if (queue.length === 0) return queue;
                const [next, ...rest] = queue;
                const userMsg = { role: 'user', content: next };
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

    const handleToolAction = (msgIdx, toolIdx, action, options = {}) => {
        const updated = [...messages];
        const tool = updated[msgIdx].toolCalls[toolIdx];
        const isTerminalTool = tool?.function && SYSTEM_RUN_TOOLS.includes(tool.function.name);
        const isFileWrite = tool?.function && FILE_WRITE_TOOLS.includes(tool.function.name);
        // once = approve/reject only this tool and skip the rest (then run)
        // all  = handled separately via handleGlobalApproveAll
        const scope = options.scope || 'once';

        updated[msgIdx].toolCalls.forEach((t, i) => {
            if (i === toolIdx) {
                t.userAction = action;
                if (action === 'rejected') {
                    t.result = "Error: User rejected the tool call.";
                    if (FILE_WRITE_TOOLS.includes(t.function?.name)) discardPreviewFile(t);
                } else {
                    // File writes are committed via PendingFileWriteCard before this callback
                    if (isFileWrite && options.alreadyCommitted) {
                        if (options.finalContent != null) {
                            const args = parseToolArgs(t.function.arguments);
                            args.content = options.finalContent;
                            if (args.fileText != null) args.fileText = options.finalContent;
                            if (args.CodeContent != null) args.CodeContent = options.finalContent;
                            t.function.arguments = typeof t.function.arguments === 'string'
                                ? JSON.stringify(args)
                                : args;
                        }
                        const args = parseToolArgs(t.function.arguments);
                        const targetPath = args.path || args.TargetFile;
                        t.result = `File successfully written: ${targetPath || 'file'}`;
                        acceptPreviewFile(t);
                        window.dispatchEvent(new CustomEvent('workspace-changed'));
                        if (targetPath && onOpenFile) {
                            const name = targetPath.split(/[/\\]/).pop();
                            onOpenFile({ path: targetPath, name, isFile: true });
                        }
                    } else {
                        t.result = undefined;
                        if (action === 'approved' && isTerminalTool) {
                            openTerminalForTool(t.id);
                        }
                        if (t.function && FILE_WRITE_TOOLS.includes(t.function.name)) {
                            const args = parseToolArgs(t.function.arguments);
                            const targetPath = args.path || args.TargetFile;
                            if (targetPath && onOpenFile) {
                                const name = targetPath.split(/[/\\]/).pop();
                                onOpenFile({ path: targetPath, name, isFile: true });
                            }
                        }
                    }
                }
            } else if (scope === 'once' && !t.userAction && t.result === undefined) {
                // One-time approval: skip sibling tools so they don't run without consent
                t.userAction = 'rejected';
                t.result = "Error: User skipped the tool call.";
                if (FILE_WRITE_TOOLS.includes(t.function?.name)) {
                    const pid = t.pendingWriteId || t.id;
                    if (pid) {
                        fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pid)}/reject`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                        }).catch(() => {});
                    }
                    discardPreviewFile(t);
                }
            }
        });
        updated[msgIdx].pendingApproval = false;
        setMessages(updated);
        saveMessages(updated, chatId);
        triggerGeneration(updated, chatId, true);
    };

    const commitPendingFileWrite = async (tool) => {
        const pid = tool.pendingWriteId || tool.id;
        if (!pid) return false;
        const args = parseToolArgs(tool.function?.arguments);
        const content = args.content ?? args.fileText ?? args.CodeContent ?? '';
        const res = await fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pid)}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
            body: JSON.stringify({ content }),
        });
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || 'Approve failed');
        }
        return true;
    };

    const handleGlobalToolAction = async (msgIdx, toolIdx, action) => {
        const updated = [...messages];
        const tool = updated[msgIdx].toolCalls[toolIdx];
        const isFileWrite = tool?.function && FILE_WRITE_TOOLS.includes(tool.function.name);
        tool.userAction = action;
        if (action === 'rejected') {
            tool.result = "Error: User rejected the tool call.";
            if (isFileWrite) {
                const pid = tool.pendingWriteId || tool.id;
                if (pid) {
                    await fetch(`http://localhost:3001/api/pending-writes/${encodeURIComponent(pid)}/reject`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-chat-id': chatId || '' },
                    }).catch(() => {});
                }
                discardPreviewFile(tool);
            }
        } else if (isFileWrite) {
            try {
                await commitPendingFileWrite(tool);
            } catch (e) {
                tool.userAction = undefined;
                console.error(e);
                return;
            }
            const args = parseToolArgs(tool.function.arguments);
            const targetPath = args.path || args.TargetFile;
            tool.result = `File successfully written: ${targetPath || 'file'}`;
            acceptPreviewFile(tool);
            window.dispatchEvent(new CustomEvent('workspace-changed'));
            if (targetPath && onOpenFile) {
                const name = targetPath.split(/[/\\]/).pop();
                onOpenFile({ path: targetPath, name, isFile: true });
            }
        } else {
            tool.result = undefined;
        }
        
        const hasMore = updated[msgIdx].toolCalls.some(t => !t.userAction && t.result === undefined);
        if (!hasMore) {
            updated[msgIdx].pendingApproval = false;
        }
        setMessages(updated);
        saveMessages(updated, chatId);
        if (!hasMore) {
            triggerGeneration(updated, chatId, true);
        }
    };

    const handleGlobalApproveAll = async (msgIdx) => {
        const updated = [...messages];
        for (const t of updated[msgIdx].toolCalls) {
            if (t.userAction || t.result !== undefined) continue;
            const isFileWrite = t.function && FILE_WRITE_TOOLS.includes(t.function.name);
            t.userAction = 'approved';
            if (isFileWrite) {
                try {
                    await commitPendingFileWrite(t);
                } catch (e) {
                    t.userAction = undefined;
                    console.error(e);
                    setMessages([...updated]);
                    return;
                }
                const args = parseToolArgs(t.function.arguments);
                const targetPath = args.path || args.TargetFile;
                t.result = `File successfully written: ${targetPath || 'file'}`;
                acceptPreviewFile(t);
                if (targetPath && onOpenFile) {
                    const name = targetPath.split(/[/\\]/).pop();
                    onOpenFile({ path: targetPath, name, isFile: true });
                }
            } else {
                t.result = undefined;
            }
        }
        updated[msgIdx].pendingApproval = false;
        window.dispatchEvent(new CustomEvent('workspace-changed'));
        setMessages(updated);
        saveMessages(updated, chatId);
        triggerGeneration(updated, chatId, true);
    };

    const handleSend = async () => {
        if (!input.trim()) return;

        if (loading) {
            setMessageQueue(prev => [...prev, input.trim()]);
            setInput('');
            return;
        }

        let targetChatId = chatId;
        let isNewChat = false;

        if (!targetChatId) {
            try {
                const res = await fetch('http://localhost:3001/api/chats', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title: input.substring(0, 30) + (input.length > 30 ? '...' : ''), folderId: 'default' })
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

        const userMsg = { role: 'user', content: input };
        const newMessages = [...messages, userMsg];
        setMessages(newMessages);
        setInput('');
        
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
                .model-menu-dropdown { position: absolute; top: calc(100% + 4px); left: 0; z-index: 2000; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 4px; display: flex; flex-direction: column; gap: 2px; min-width: 190px; box-shadow: 0 8px 24px rgba(0,0,0,0.6); max-height: 260px; overflow-y: auto; }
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
                                if (!displayModels.find(m => m.name === model)) displayModels = [{name: model}, ...displayModels];
                                return displayModels.map(m => (
                                    <button key={m.name} onClick={() => { setModel(m.name); setShowModelMenu(false); saveModelToConfig(m.name); }}
                                        style={{ padding: '6px 8px', textAlign: 'left', fontSize: '12px', borderRadius: '4px', background: model === m.name ? 'var(--bg-tertiary)' : 'transparent', color: model === m.name ? 'var(--accent-primary)' : 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer', border: 'none' }}>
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
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', marginLeft: 'auto' }}>
                    {getModelCapabilities(model).map((cap, i) => (
                        <span key={i} title={cap.label} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', background: 'rgba(0, 255, 70, 0.05)', border: '1px solid rgba(0, 255, 70, 0.2)', padding: '3px 8px', borderRadius: '10px', color: 'var(--accent-primary)', flexShrink: 0, fontWeight: 500, boxShadow: '0 0 8px rgba(0,255,70,0.05)' }}>
                            {cap.icon}
                            <span className="toolbar-text">{cap.label}</span>
                        </span>
                    ))}
                </div>

            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {!chatId && (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '40px' }}>
                        <p style={{ fontSize: '14px' }}>Select or create a chat history to begin.</p>
                    </div>
                )}

                {chatId && messages.length === 0 && (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '40px' }}>
                        <Cpu size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
                        <p style={{ fontSize: '14px' }}>I am ready to help you write code.</p>
                    </div>
                )}

                {messages.map((msg, idx) => (
                    <MessageBubble
                        key={idx}
                        msg={msg}
                        idx={idx}
                        liveToolOutput={liveToolOutput}
                        toolStatuses={toolStatuses}
                        onDelete={handleDeleteMsg}
                        onEdit={handleEditMsg}
                        onRewind={handleRewind}
                        onToolAction={handleToolAction}
                        onApproveAll={handleGlobalApproveAll}
                        onOpenFile={onOpenFile}
                        onRetry={handleRetry}
                        chatId={chatId}
                    />
                ))}
                {(() => {
                    const knownIds = new Set();
                    messages.forEach(m => (m.toolCalls || []).forEach(t => {
                        if (t.pendingWriteId) knownIds.add(String(t.pendingWriteId));
                        if (t.id && FILE_WRITE_TOOLS.includes(t.function?.name)) knownIds.add(String(t.id));
                    }));
                    const orphanPending = cursorPendingWrites.filter(pw => !knownIds.has(String(pw.id)));
                    if (!orphanPending.length) return null;
                    return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {orphanPending.map(pw => (
                            <div key={pw.id} style={{
                                border: '1px solid var(--border-color)',
                                borderRadius: 'var(--radius-md)',
                                background: 'var(--bg-tertiary)',
                                overflow: 'hidden',
                            }}>
                                <div style={{ padding: '8px 10px', fontSize: 12, color: 'var(--warning)', fontWeight: 600 }}>
                                    📝 Pending file (from agent): {pw.path}
                                </div>
                                <PendingFileWriteCard
                                    pendingId={pw.id}
                                    filePath={pw.path}
                                    initialContent={pw.content || ''}
                                    chatId={chatId}
                                    onApproved={() => {
                                        setCursorPendingWrites(prev => prev.filter(x => x.id !== pw.id));
                                        window.dispatchEvent(new CustomEvent('workspace-changed'));
                                        if (pw.path && onOpenFile) {
                                            const name = String(pw.path).split(/[/\\]/).pop();
                                            onOpenFile({ path: pw.path, name, isFile: true });
                                        }
                                    }}
                                    onRejected={() => {
                                        setCursorPendingWrites(prev => prev.filter(x => x.id !== pw.id));
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                    );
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

            <div style={{ padding: '16px', position: 'relative', overflow: 'visible', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {/* Top Row: Approve buttons only (model selector moved to header) */}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', zIndex: 300 }}>
                    
                    {/* Dynamic Global Approve Buttons */}
                    {(() => {
                        let pendingMsgIdx = -1;
                        let pendingToolIdx = -1;
                        for (let i = messages.length - 1; i >= 0; i--) {
                            if (messages[i].pendingApproval) {
                                pendingMsgIdx = i;
                                const firstPending = messages[i].toolCalls.findIndex(t => !t.userAction && t.result === undefined);
                                if (firstPending !== -1) {
                                    pendingToolIdx = firstPending;
                                }
                                break;
                            }
                        }
                        
                        if (pendingMsgIdx !== -1 && pendingToolIdx !== -1) {
                            const currentTool = messages[pendingMsgIdx].toolCalls[pendingToolIdx];
                            // File writes have their own Approve/Edit card — don't duplicate here
                            if (FILE_WRITE_TOOLS.includes(currentTool?.function?.name)) {
                                return null;
                            }
                            let toolName = currentTool.function ? currentTool.function.name : 'Unknown';
                            try {
                                const args = typeof currentTool.function.arguments === 'string' ? JSON.parse(currentTool.function.arguments) : currentTool.function.arguments;
                                if (args.command || args.CommandLine) toolName = args.command || args.CommandLine;
                                else if (args.path || args.TargetFile) toolName = args.path || args.TargetFile;
                            } catch(e) {}
                            
                            if (toolName.length > 22) toolName = toolName.substring(0, 22) + '...';
                            
                            return (
                                <div dir="rtl" style={{ display: 'flex', gap: '6px', height: 'fit-content', flexWrap: 'wrap', width: '100%', alignItems: 'center' }}>
                                    <button title={`אישור חד פעמי: ${toolName}`} onClick={() => handleToolAction(pendingMsgIdx, pendingToolIdx, 'approved', { scope: 'once' })} style={{ flex: '1 1 130px', minWidth: 0, padding: '7px 10px', background: 'rgba(39, 201, 63, 0.15)', color: 'var(--success)', border: '1px solid rgba(39, 201, 63, 0.35)', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', overflow: 'hidden', whiteSpace: 'nowrap' }}><Check size={12} style={{ flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>אישור חד פעמי</span></button>
                                    <button title="אישור על כל הפעולות הממתינות" onClick={() => handleGlobalApproveAll(pendingMsgIdx)} style={{ flex: '1 1 120px', minWidth: 0, padding: '7px 10px', background: 'rgba(59, 130, 246, 0.15)', color: '#93c5fd', border: '1px solid rgba(59, 130, 246, 0.35)', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', whiteSpace: 'nowrap' }}><Check size={12} style={{ flexShrink: 0 }} /><span>אישור על הכל</span></button>
                                    <button title={`סירוב: ${toolName}`} onClick={() => handleToolAction(pendingMsgIdx, pendingToolIdx, 'rejected')} style={{ flex: '0 1 90px', minWidth: 0, padding: '7px 10px', background: 'var(--bg-secondary)', border: '1px solid rgba(239, 68, 68, 0.35)', color: 'var(--danger)', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', overflow: 'hidden', whiteSpace: 'nowrap' }}><X size={12} style={{ flexShrink: 0 }} /><span>סירוב</span></button>
                                </div>
                            );
                        }
                        return null;
                    })()}
                </div>

                {loading && (() => {
                    const lastMsg = messages[messages.length - 1];
                    const commandTools = (lastMsg && lastMsg.toolCalls) ? lastMsg.toolCalls.filter(t => t.function && ['run_terminal_command', 'run_command', 'manage_background_tasks', 'manage_task'].includes(t.function.name)) : [];
                    const hasCommands = commandTools.length > 0;
                    
                    const fileTools = (lastMsg && lastMsg.toolCalls) ? lastMsg.toolCalls.filter(t => t.function && FILE_WRITE_TOOLS.includes(t.function.name)) : [];
                    const hasFileEdits = fileTools.length > 0;
                    
                    let statusText = 'AI is processing...';
                    if (hasCommands) statusText = 'Executing command tasks... (Click to view terminal)';
                    else if (hasFileEdits) statusText = 'Editing files...';
                    
                    const content = (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-primary)', fontSize: '11px', fontFamily: 'var(--font-mono)' }}>
                            <Loader size={12} style={{ animation: 'spin 1.5s linear infinite' }} />
                            <span>{statusText}</span>
                            {hasFileEdits && (
                                <div style={{ display: 'flex', gap: '4px', marginLeft: '8px', overflowX: 'auto', maxWidth: '200px' }}>
                                    {fileTools.map((t, i) => {
                                        let fileName = 'Unknown';
                                        try {
                                            const args = typeof t.function.arguments === 'string' ? JSON.parse(t.function.arguments) : t.function.arguments;
                                            const pathStr = args.TargetFile || args.path || '';
                                            fileName = pathStr.split(/[/\\]/).pop();
                                        } catch(e) {}
                                        return <span key={i} style={{ background: 'rgba(0, 255, 100, 0.1)', color: 'var(--success)', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', whiteSpace: 'nowrap' }}>{fileName}</span>;
                                    })}
                                </div>
                            )}
                        </div>
                    );
                    
                    const stopBtn = (
                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleStop(); }} style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '4px', padding: '2px 8px', fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                            <Square size={10} fill="currentColor" /> Stop Task
                        </button>
                    );

                    if (hasCommands) {
                        return (
                            <details 
                                style={{ background: 'rgba(40, 200, 220, 0.05)', border: '1px solid rgba(40, 200, 220, 0.2)', borderRadius: 'var(--radius-md)', zIndex: 250, overflow: 'hidden' }}
                                onToggle={(e) => {
                                    if (e.target.open) openTerminalForTool(commandTools[0]?.id);
                                }}
                            >
                                <summary 
                                    style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', outline: 'none', listStyle: 'none' }}
                                    onClick={() => openTerminalForTool(commandTools[0]?.id)}
                                >
                                    {content}
                                    {stopBtn}
                                </summary>
                                <div style={{ padding: '12px', borderTop: '1px solid rgba(40, 200, 220, 0.2)', maxHeight: '200px', overflowY: 'auto', fontSize: '11px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', whiteSpace: 'pre-wrap', background: 'rgba(0,0,0,0.2)' }}>
                                    {commandTools.map((t, i) => {
                                        let args = {};
                                        if (t.function && t.function.arguments) {
                                            try { args = typeof t.function.arguments === 'string' ? JSON.parse(t.function.arguments) : t.function.arguments; } catch(e) {}
                                        }
                                        const title = t.function ? t.function.name : 'Unknown Tool';
                                        const name = args.command || args.CommandLine || args.TargetFile || args.path || title;
                                        const output = liveToolOutput[t.id] || (toolStatuses[t.id] === 'completed' ? (t.result ? formatTerminalToolDetails(t.result) : 'Finished.') : (t.userAction === 'rejected' ? 'Skipped.' : 'Running...'));
                                        return (
                                            <div 
                                                key={i} 
                                                onClick={() => openTerminalForTool(t.id)}
                                                style={{ marginBottom: i < commandTools.length - 1 ? '8px' : '0', borderBottom: i < commandTools.length - 1 ? '1px solid rgba(255,255,255,0.1)' : 'none', paddingBottom: i < commandTools.length - 1 ? '8px' : '0', cursor: 'pointer' }}
                                                title="Click to view live terminal"
                                            >
                                                <div style={{ color: 'var(--accent-primary)', fontWeight: 600, marginBottom: '4px' }}>[{title}] {name}</div>
                                                <div style={{ opacity: 0.7, wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>{typeof output === 'string' ? formatTerminalToolDetails(output) : output}</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </details>
                        );
                    } else {
                        return (
                            <div style={{ padding: '8px 12px', background: 'rgba(40, 200, 220, 0.05)', border: '1px solid rgba(40, 200, 220, 0.2)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 250 }}>
                                {content}
                                {stopBtn}
                            </div>
                        );
                    }
                })()}

                <ChatProcessManager chatId={chatId} />

                <div style={{
                    display: 'flex', flexDirection: 'column', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)', position: 'relative'
                }}>
                    <div className="chat-toolbar-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '8px 12px', background: 'rgba(0,0,0,0.2)', borderTopLeftRadius: 'var(--radius-md)', borderTopRightRadius: 'var(--radius-md)', borderBottom: '1px solid var(--border-color)', position: 'relative', zIndex: 200 }}>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', flex: 1 }}>
                            {/* Role selector */}
                            <div style={{ position: 'relative', zIndex: 100 }}>
                                <button
                                    onClick={() => { setShowRoleMenu(!showRoleMenu); setShowModelMenu(false); setShowShellMenu(false); }}
                                    style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '4px 6px', borderRadius: 'var(--radius-sm)' }}
                                >
                                    <span className="toolbar-text" style={{ maxWidth: '70px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{role}</span> <ChevronDown size={12} />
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
                                    style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: systemAccess ? 'var(--danger)' : 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '4px 6px', borderRadius: 'var(--radius-sm)' }}
                                    title={systemAccess ? "Full System Access (Dangerous)" : "Workspace Only (Safe)"}
                                >
                                    {systemAccess ? <ShieldAlert size={12} /> : <Shield size={12} />}
                                    <span className="toolbar-text" style={{ maxWidth: '70px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{systemAccess ? "System" : "Workspace"}</span>
                                </button>
                            </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', position: 'relative' }}>
                            <div style={{ position: 'relative' }}>
                                <button
                                    onClick={() => { setShowShellMenu(!showShellMenu); setShowToolConfig(false); setShowRoleMenu(false); setShowModelMenu(false); }}
                                    style={{
                                        padding: '6px', borderRadius: 'var(--radius-sm)',
                                        background: 'transparent',
                                        color: terminalShell !== 'default' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                        border: `1px solid ${terminalShell !== 'default' ? 'rgba(0, 255, 70, 0.3)' : 'var(--border-color)'}`,
                                        transition: 'all 0.2s ease', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        width: '28px', height: '28px'
                                    }}
                                    title={`Terminal: ${getTerminalShellLabel(terminalShell)}`}
                                >
                                    <Terminal size={14} />
                                </button>
                                {showShellMenu && (
                                    <div style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '6px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '180px', boxShadow: '0 4px 16px rgba(0,0,0,0.8)', zIndex: 9999 }}>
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
                            <button 
                                onClick={() => {
                                    if (allowedTools.includes('search_web')) {
                                        setAllowedTools(allowedTools.filter(t => t !== 'search_web'));
                                    } else {
                                        setAllowedTools([...allowedTools, 'search_web']);
                                    }
                                }}
                                style={{ 
                                    padding: '6px', borderRadius: 'var(--radius-sm)', 
                                    background: allowedTools.includes('search_web') ? 'var(--accent-primary)' : 'transparent', 
                                    color: allowedTools.includes('search_web') ? '#000000' : 'var(--text-secondary)',
                                    border: `1px solid ${allowedTools.includes('search_web') ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                                    transition: 'all 0.2s ease', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}
                                title={allowedTools.includes('search_web') ? "Web Search Enabled" : "Enable Web Search"}
                            >
                                <Globe size={14} />
                            </button>
                            <button 
                                onClick={() => setEnableTools(!enableTools)}
                                style={{ 
                                    padding: '6px', borderRadius: 'var(--radius-sm)', 
                                    background: enableTools ? 'var(--accent-primary)' : 'transparent', 
                                    color: enableTools ? '#000000' : 'var(--text-secondary)',
                                    border: `1px solid ${enableTools ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                                    transition: 'all 0.2s ease', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}
                                title={enableTools ? "Tools Enabled" : "Enable Tools"}
                            >
                                <Wrench size={14} />
                            </button>

                            {enableTools && (
                                <button 
                                    onClick={() => setShowToolConfig(!showToolConfig)}
                                    style={{ padding: '4px', color: 'var(--text-muted)' }}
                                    title="Configure Tools"
                                >
                                    <Settings size={14} />
                                </button>
                            )}
                            {showToolConfig && enableTools && (
                                <div style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '200px', boxShadow: '0 4px 16px rgba(0,0,0,0.8)', zIndex: 9999 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px', marginBottom: '4px' }}>
                                        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>Tool Configuration</span>
                                        <button onClick={() => setShowToolConfig(false)} style={{ color: 'var(--text-muted)' }}><X size={14}/></button>
                                    </div>

                                    {/* Allowed Tools */}
                                    <div style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px' }}>Allowed Tools</div>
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
                                        Auto approve (לא כולל הרצות מערכת / כתיבת קבצים)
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
                                <button
                                    onClick={handleSend}
                                    disabled={!input.trim()}
                                    style={{
                                        padding: '6px', background: input.trim() ? 'var(--accent-primary)' : 'transparent',
                                        color: input.trim() ? 'var(--bg-primary)' : 'var(--text-muted)',
                                        borderRadius: 'var(--radius-sm)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        width: '28px', height: '28px', transition: 'all 0.2s ease'
                                    }}
                                >
                                    <Send size={16} />
                                </button>
                            )}
                        </div>
                    </div>
                    <textarea
                        dir="auto"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                            }
                        }}
                        placeholder={
                            loading && messageQueue.length > 0
                                ? `${messageQueue.length} message(s) queued…`
                                : loading
                                    ? 'Type to queue another message…'
                                    : (chatId ? `Ask ${role}...` : 'Select or create a chat to start...')
                        }
                        style={{
                            flex: 1, background: 'transparent', border: 'none', color: 'var(--text-primary)',
                            padding: '12px 16px', outline: 'none', resize: 'none', minHeight: '80px',
                            maxHeight: '200px', overflowY: 'auto'
                        }}
                    />
                </div>
            </div>
        </div>
    );
};

export default ChatPanel;
