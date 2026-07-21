import React from 'react';
import { ListChecks, Check, Circle, Loader, X, Play, FilePlus2, FilePen, Trash2, Search } from 'lucide-react';

const WRITE = new Set(['write_file', 'write_to_file', 'write', 'edit', 'replace_file_content', 'multi_replace_file_content', 'apply_patch']);
const RUN = new Set(['run_terminal_command', 'run_command', 'shell', 'Shell', 'bash', 'Bash']);
const READ = new Set(['read_file', 'read', 'readFile', 'cat', 'grep', 'search_replace', 'list_dir', 'list_files', 'glob', 'Glob', 'Read', 'Grep']);
const DELETE = new Set(['delete_file', 'delete']);

const base = (p) => String(p || '').split(/[/\\]/).pop() || String(p || '');

function parseArgs(a) {
    if (a && typeof a === 'object') return a;
    try { return JSON.parse(a || '{}'); } catch { return {}; }
}

/** Human, Cursor-style step label for a tool call. */
function stepLabel(t) {
    const name = t?.function?.name || 'step';
    const args = parseArgs(t?.function?.arguments);
    if (WRITE.has(name)) {
        const f = base(args.path || args.TargetFile || args.file || args.filePath || 'file');
        const isEdit = t.originalContent && String(t.originalContent).length > 0;
        return { icon: isEdit ? FilePen : FilePlus2, text: `${isEdit ? 'Edit' : 'Create'} ${f}` };
    }
    if (RUN.has(name)) {
        const cmd = String(args.command || args.CommandLine || args.cmd || '').trim();
        return { icon: Play, text: `Run: ${cmd.length > 44 ? cmd.slice(0, 44) + '…' : (cmd || 'command')}` };
    }
    if (DELETE.has(name)) return { icon: Trash2, text: `Delete ${base(args.path || args.TargetFile || 'file')}` };
    if (READ.has(name)) {
        const f = base(args.path || args.TargetFile || args.file || args.pattern || '');
        return { icon: Search, text: f ? `Read ${f}` : 'Search workspace' };
    }
    return { icon: Circle, text: name.replace(/_/g, ' ') };
}

/** done | running | pending | skipped */
function stepStatus(t, { pendingApproval, toolStatuses }) {
    if (t.userAction === 'rejected') return 'skipped';
    const live = toolStatuses?.[t.id] || t.status;
    if (live === 'running' || live === 'in_progress') return 'running';
    if (t.result !== undefined || t.userAction === 'approved' || live === 'completed') return 'done';
    if (pendingApproval && !t.userAction && t.result === undefined) return 'pending';
    return 'pending';
}

const STATUS_UI = {
    done: { Icon: Check, color: '#4ade80' },
    running: { Icon: Loader, color: '#22d3ee', spin: true },
    pending: { Icon: Circle, color: '#a1a1aa' },
    skipped: { Icon: X, color: '#f87171' },
};

/**
 * Cursor-style plan / todo checklist synthesised from the agent's tool calls.
 * Shows each step with a live status tick.
 */
const PlanChecklist = ({ toolCalls = [], pendingApproval = false, toolStatuses = {} }) => {
    const steps = toolCalls.filter((t) => t && t.function && t.function.name);
    if (steps.length < 1) return null;

    const statuses = steps.map((t) => stepStatus(t, { pendingApproval, toolStatuses }));
    const done = statuses.filter((s) => s === 'done').length;
    const total = steps.length;
    const allDone = done === total;

    return (
        <details
            dir="ltr"
            style={{
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 9,
                background: 'rgba(255,255,255,0.03)',
                overflow: 'hidden',
                marginTop: 8,
                marginBottom: 8,
            }}
        >
            <summary style={{
                display: 'flex', alignItems: 'center', gap: 7, padding: '8px 12px',
                background: 'rgba(255,255,255,0.04)', cursor: 'pointer',
                outline: 'none', userSelect: 'none', listStyle: 'none'
            }}>
                <ListChecks size={13} color={allDone ? '#4ade80' : '#60a5fa'} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.03em', color: '#d4d4d8' }}>AI Execution Plan</span>
                <span style={{
                    marginLeft: 'auto', fontSize: 10, fontWeight: 700,
                    color: allDone ? '#4ade80' : '#71717a',
                    fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                }}>
                    {done}/{total}
                </span>
            </summary>
            <div style={{ padding: '6px 0', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                {steps.map((t, i) => {
                    const st = statuses[i];
                    const { Icon, color, spin } = STATUS_UI[st];
                    const { text } = stepLabel(t);
                    return (
                        <div key={t.id || i} style={{
                            display: 'flex', alignItems: 'center', gap: 8, padding: '4px 12px',
                            opacity: st === 'skipped' ? 0.55 : 1,
                        }}>
                            <Icon
                                size={13}
                                color={color}
                                style={spin ? { animation: 'spin 1.2s linear infinite', flexShrink: 0 } : { flexShrink: 0 }}
                            />
                            <span style={{
                                fontSize: 11.5,
                                color: st === 'done' ? '#a1a1aa' : (st === 'pending' ? '#e4e4e7' : '#d4d4d8'),
                                textDecoration: st === 'skipped' ? 'line-through' : 'none',
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                            }}>
                                {text}
                            </span>
                        </div>
                    );
                })}
            </div>
        </details>
    );
};

export default PlanChecklist;
