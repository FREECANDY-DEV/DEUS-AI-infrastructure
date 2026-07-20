const express = require('express');
const router = express.Router();
const { Ollama } = require('ollama');
const fs = require('fs').promises;
const path = require('path');

const MAX_TOOL_FILE_READ_SIZE = 256 * 1024; // 256 KB

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });
const {
    getWorkspaceRoot, resolveInWorkspace, extractBalancedJson, tryParseToolJson, getChatIdFromReq
} = require('../utils');
const {
    supportsQuotaTracking, recordUsage
} = require('../utils/usage-store');
const {
    formatTerminalResult,
    formatTerminalSummaryForChat,
    stripAnsi: stripAnsiTerminal
} = require('../terminalUtils');
const { FINANCE_PLUGIN_PROMPT } = require('../utils/financePluginPrompt');

const FRONTEND_MSG_FIELDS = new Set([
    'toolCalls', 'pendingApproval', 'actionStates', 'actionResults',
    'responseTime', 'proposedActions', 'userAction', 'isEditing', 'image', 'dbSnapshot'
]);

const normalizeToolCall = (tool) => {
    if (!tool?.function) return tool;
    let args = tool.function.arguments;
    if (typeof args === 'object' && args !== null) {
        args = JSON.stringify(args);
    } else if (typeof args !== 'string') {
        args = '{}';
    } else {
        try { JSON.parse(args); } catch (e) {
            args = JSON.stringify({ raw: args });
        }
    }
    const out = {
        id: tool.id || ('call_' + Math.random().toString(36).substring(2, 10)),
        type: 'function',
        function: {
            name: tool.function.name,
            arguments: args
        }
    };
    // Preserve approval / execution state across sequential approve→execute rounds
    if (tool.result !== undefined) out.result = tool.result;
    if (tool.userAction) out.userAction = tool.userAction;
    if (tool.pendingWriteId) out.pendingWriteId = tool.pendingWriteId;
    if (tool.pendingTempPath) out.pendingTempPath = tool.pendingTempPath;
    if (tool.originalContent != null) out.originalContent = tool.originalContent;
    if (tool.diff) out.diff = tool.diff;
    if (tool.isManual) out.isManual = true;
    return out;
};

const sendStreamFinish = (res, payload) => {
    if (res.writableEnded || res.destroyed) return;
    try {
        res.write(JSON.stringify({ type: 'finish', ...payload }) + '\n');
        res.end();
    } catch (e) {
        try { res.end(); } catch (_) {}
    }
};

// Turn raw provider errors (often huge JSON blobs) into a short, human-readable message.
const humanizeProviderError = (rawError, provider = '') => {
    let raw = '';
    if (typeof rawError === 'string') raw = rawError;
    else if (rawError && rawError.message) raw = rawError.message;
    else { try { raw = JSON.stringify(rawError); } catch (_) { raw = String(rawError); } }

    // Try to pull a status code and nested message out of the blob.
    let status = rawError?.status || rawError?.statusCode || rawError?.code;
    let nestedMessage = '';
    let retryAfter = '';
    const jsonStart = raw.indexOf('{');
    if (jsonStart !== -1) {
        try {
            const parsed = JSON.parse(raw.slice(jsonStart));
            const errObj = parsed.error || parsed;
            nestedMessage = errObj.message || '';
            status = status || errObj.code || errObj.status;
            const retryMatch = nestedMessage.match(/retry in ([\d.]+)s/i);
            if (retryMatch) retryAfter = retryMatch[1];
        } catch (_) { /* not JSON, ignore */ }
    }
    if (!retryAfter) {
        const retryMatch = raw.match(/retry in ([\d.]+)s/i);
        if (retryMatch) retryAfter = retryMatch[1];
    }

    const statusNum = typeof status === 'number' ? status : parseInt(status, 10);
    const providerLabel = provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : 'The AI provider';
    const blob = (nestedMessage || raw).toLowerCase();

    let title = 'Something went wrong';
    let detail = nestedMessage || raw;
    let hint = '';
    let kind = 'error';

    // Diagnostic: surface what the provider actually said (helps tell rate-limit from quota).
    console.error(`[provider-error] provider=${provider} status=${statusNum || '?'} raw=${(nestedMessage || raw).slice(0, 400)}`);

    // A transient rate-limit ("too many requests too fast") is NOT the same as an exhausted
    // quota. Only call it a quota/plan problem when the text actually says so.
    // (Local Ollama never has quota/rate limits — skip both branches for it.)
    const quotaWords = /quota|resource_exhausted|insufficient|exceeded your|out of (credits|tokens)|billing|upgrade your plan|not enough credit/i;
    const rateWords = /rate.?limit|too many requests|slow down|retry in [\d.]/i;
    const isQuota = provider !== 'ollama' && quotaWords.test(blob);
    const isRateLimit = provider !== 'ollama' && !isQuota && (rateWords.test(blob) || statusNum === 429 || !!retryAfter);

    if (isRateLimit) {
        kind = 'rate_limit';
        title = 'Slow down — too many requests';
        detail = `${providerLabel} temporarily rate-limited the request (too many calls in a short time). Your quota is NOT used up.`
            + (nestedMessage ? `\n\n_Provider said:_ ${nestedMessage}` : '');
        hint = retryAfter
            ? `This is temporary — try again in about ${Math.ceil(parseFloat(retryAfter))} seconds.`
            : `This is temporary — wait a few seconds and send again.`;
    } else if (isQuota) {
        kind = 'quota';
        title = 'Usage limit reached';
        detail = `${providerLabel} rejected the request because you hit your quota or plan limit.`
            + (nestedMessage ? `\n\n_Provider said:_ ${nestedMessage}` : '');
        hint = retryAfter
            ? `Try again in about ${Math.ceil(parseFloat(retryAfter))} seconds, switch to another model/provider, or upgrade your plan.`
            : `Wait a bit and try again, switch to another model/provider (e.g. a local Ollama model), or upgrade your plan.`;
    } else if (statusNum === 401 || statusNum === 403 || blob.includes('api key') || blob.includes('unauthorized') || blob.includes('permission')) {
        kind = 'auth';
        title = 'Invalid or missing API key';
        detail = `${providerLabel} could not authenticate the request.`;
        hint = 'Open Settings and check that the API key for this provider is correct and active.';
    } else if (statusNum === 404 || blob.includes('model') && blob.includes('not found')) {
        kind = 'model';
        title = 'Model not available';
        detail = `${providerLabel} does not recognize the selected model.`;
        hint = 'Pick a different model from the model menu.';
    } else if (blob.includes('econnrefused') || blob.includes('fetch failed') || blob.includes('network') || blob.includes('timeout')) {
        kind = 'network';
        title = 'Connection problem';
        detail = `Could not reach ${providerLabel}.`;
        hint = 'Check your internet connection, or make sure your local model server (Ollama) is running.';
    }

    return { kind, title, detail: detail.trim(), hint, retryAfter, provider, status: statusNum || null };
};

const formatErrorForChat = (info) => {
    let out = `### ⚠️ ${info.title}\n\n${info.detail}`;
    if (info.hint) out += `\n\n**What you can do:** ${info.hint}`;
    return out;
};

const sendStreamError = (res, errorMessage, partialMessage = null, provider = '') => {
    const info = humanizeProviderError(errorMessage, provider);
    sendStreamFinish(res, {
        error: info.detail || info.title,
        errorInfo: info,
        message: partialMessage || {
            role: 'assistant',
            content: formatErrorForChat(info),
            isError: true,
            errorInfo: info
        }
    });
};

const buildToolResultSummary = (toolCalls) => {
    const lines = (toolCalls || [])
        .filter(t => t?.result)
        .map(t => {
            const name = t.function?.name || 'tool';
            if (name === 'write_file') {
                try {
                    const args = typeof t.function.arguments === 'string'
                        ? JSON.parse(t.function.arguments)
                        : (t.function.arguments || {});
                    return `✓ Wrote file: ${args.path || 'unknown'}`;
                } catch (e) {
                    return `✓ ${name}: ${stripAnsiTerminal(String(t.result)).slice(0, 200)}`;
                }
            }
            if (name === 'run_terminal_command' || name === 'run_command') {
                let args = {};
                try {
                    args = typeof t.function.arguments === 'string'
                        ? JSON.parse(t.function.arguments)
                        : (t.function.arguments || {});
                } catch (e) { /* ignore */ }
                const command = args.command || args.CommandLine || '';
                const summary = formatTerminalSummaryForChat(t.result, command);
                return `✓ run_terminal_command: ${summary}`;
            }
            return `✓ ${name}: ${stripAnsiTerminal(String(t.result)).slice(0, 300)}`;
        });
    return lines.length ? lines.join('\n') : 'Action completed successfully.';
};

/** Ollama/local models use manual <tool> tags — strip native tool_calls from history to avoid parse errors. */
const prepareMessagesForOllama = (messages) => {
    return normalizeMessagesForApi(messages).map((msg) => {
        if (msg.role === 'assistant' && msg.tool_calls?.length) {
            return { role: 'assistant', content: msg.content || '' };
        }
        if (msg.role === 'tool') {
            return {
                role: 'user',
                content: `[Tool result for ${msg.name || 'tool'}]: ${msg.content || ''}`
            };
        }
        return msg;
    });
};

const normalizeMessagesForApi = (messages) => {
    if (!Array.isArray(messages)) return [];
    return messages.map((msg) => {
        const m = { ...msg };
        const rawToolCalls = m.tool_calls || m.toolCalls;
        if (rawToolCalls && Array.isArray(rawToolCalls)) {
            m.tool_calls = rawToolCalls.map(normalizeToolCall);
        }
        for (const key of FRONTEND_MSG_FIELDS) {
            delete m[key];
        }
        return m;
    });
};

const tools = [
  {
    type: 'function',
    function: {
      name: 'search_web',
      description: 'Search the web using plain natural-language queries only (no advanced operators). Use for current information, news, or facts not in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The web search query'
          }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read the contents of a file in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'The relative path to the file to read (e.g., frontend/src/App.jsx)'
          }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Write content to a file in the workspace. Overwrites existing content.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'The relative path to the file to write. (e.g., frontend/src/App.jsx)'
          },
          content: {
            type: 'string',
            description: 'The full new content of the file.'
          }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_terminal_command',
      description: 'Run a shell command in the workspace and get the output immediately. Use this to execute code, check directories, etc.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            description: 'The shell command to execute (e.g., node script.js, ls, dir)'
          },
          cwd: {
            type: 'string',
            description: '(Optional) The working directory to execute the command in. Defaults to the workspace root.'
          },
          is_background: {
            type: 'boolean',
            description: 'If true, the command will be spawned as a running task and return immediately. Use this for long-running processes.'
          }
        },
        required: ['command']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'manage_running_tasks',
      description: 'List all active running tasks or kill a specific task by its ID. (Alias: manage_background_tasks)',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'kill'], description: 'Action to perform.' },
          taskId: { type: 'string', description: 'The ID of the task to kill (required if action is "kill").' }
        },
        required: ['action']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'manage_background_tasks',
      description: 'Deprecated alias of manage_running_tasks — list or kill running tasks by ID.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'kill'], description: 'Action to perform.' },
          taskId: { type: 'string', description: 'The ID of the task to kill (required if action is "kill").' }
        },
        required: ['action']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List the contents of a directory in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'The relative path to the directory to list (e.g., frontend/src). Use "." for root.'
          }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'delete_file',
      description: 'Delete a file or directory in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'The relative path to the file or directory to delete.'
          }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_folder',
      description: 'Create a new directory in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'The relative path of the new directory.'
          }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'move_file',
      description: 'Move or rename a file or directory in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          source: {
            type: 'string',
            description: 'The current relative path.'
          },
          destination: {
            type: 'string',
            description: 'The new relative path.'
          }
        },
        required: ['source', 'destination']
      }
    }
  }
];

global.activeToolProcesses = new Map();

const availableFunctions = {
  search_web: async (args) => {
    try {
      const { searchWeb } = require('./web-search');
      let query = String(args.query || '').replace(/\b(site:|inurl:|intitle:|intext:|filetype:|cache:|related:)\S*/gi, '').trim();
      if (!query) return 'Error: empty search query after removing unsupported operators.';
      const data = await searchWeb(query);
      if (!data.results?.length) return `Web search for "${args.query}" returned no results.`;
      return data.results.map((r, i) =>
        `${i + 1}. ${r.title}\n   ${r.snippet || ''}\n   ${r.url || ''}`
      ).join('\n\n');
    } catch (e) {
      return `Error searching the web: ${e.message}`;
    }
  },
  read_file: async (args, req) => {
    try {
        const resolved = resolveInWorkspace(req, args.path, { permissions: req.body.permissions });
        if (!resolved.ok) return `Error: ${resolved.error}`;
        const { targetPath } = resolved;
        const stat = await fs.stat(targetPath);
        if (!stat.isFile()) {
            return `Error: ${args.path} is not a file.`;
        }
        if (stat.size > MAX_TOOL_FILE_READ_SIZE) {
            const fd = await fs.open(targetPath, 'r');
            const buffer = Buffer.alloc(MAX_TOOL_FILE_READ_SIZE);
            await fd.read(buffer, 0, MAX_TOOL_FILE_READ_SIZE, 0);
            await fd.close();
            const preview = buffer.toString('utf8');
            return `File is too large to read fully (${stat.size} bytes). Showing first ${MAX_TOOL_FILE_READ_SIZE} bytes:\n\n${preview}`;
        }
        const content = await fs.readFile(targetPath, 'utf8');
        return content;
    } catch(e) { return `Error reading file: ${e.message}`; }
  },
  write_file: async (args, req) => {
    try {
        const resolved = resolveInWorkspace(req, args.path, { permissions: req.body.permissions });
        if (!resolved.ok) return `Error: ${resolved.error}`;
        const { targetPath } = resolved;
        // When not in executingTools mode, stage to a temp pending file instead of writing final path.
        if (!req.body.executingTools) {
            const { stagePendingWrite } = require('../utils/pending-writes');
            const chatId = getChatIdFromReq(req);
            let originalContent = null;
            let existed = false;
            try {
                originalContent = await fs.readFile(targetPath, 'utf8');
                existed = true;
            } catch (_) {}
            const pendingId = args.pendingId || `pw-${Date.now().toString(36)}`;
            const entry = await stagePendingWrite({
                id: pendingId,
                chatId,
                targetPath,
                relPath: args.path,
                content: args.content ?? '',
                backup: { targetPath, originalContent, existed },
            });
            return `Pending write staged (awaiting user approval): ${entry.id}\nTemp: ${entry.tempPath}\nTarget: ${targetPath}`;
        }
        await fs.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.writeFile(targetPath, args.content, 'utf8');
        return `File successfully written: ${targetPath}`;
    } catch(e) { return `Error writing file: ${e.message}`; }
  },
  list_files: async (args, req) => {
    try {
        const resolved = resolveInWorkspace(req, args.path || '.', { permissions: req.body.permissions });
        if (!resolved.ok) return `Error: ${resolved.error}`;
        const { targetPath } = resolved;
        const dirents = await fs.readdir(targetPath, { withFileTypes: true });
        const list = dirents.map(d => `${d.isDirectory() ? '[DIR]' : '[FILE]'} ${d.name}`).join('\n');
        return list || "Directory is empty.";
    } catch(e) { return `Error listing files: ${e.message}`; }
  },
  delete_file: async (args, req) => {
    try {
        const resolved = resolveInWorkspace(req, args.path, { permissions: req.body.permissions });
        if (!resolved.ok) return `Error: ${resolved.error}`;
        const { targetPath } = resolved;
        await fs.rm(targetPath, { recursive: true, force: true });
        return `Successfully deleted ${targetPath}`;
    } catch(e) { return `Error deleting file: ${e.message}`; }
  },
  create_folder: async (args, req) => {
    try {
        const resolved = resolveInWorkspace(req, args.path, { permissions: req.body.permissions });
        if (!resolved.ok) return `Error: ${resolved.error}`;
        const { targetPath } = resolved;
        await fs.mkdir(targetPath, { recursive: true });
        return `Successfully created folder ${targetPath}`;
    } catch(e) { return `Error creating folder: ${e.message}`; }
  },
  move_file: async (args, req) => {
    try {
        const source = resolveInWorkspace(req, args.source, { permissions: req.body.permissions });
        if (!source.ok) return `Error: ${source.error}`;
        const dest = resolveInWorkspace(req, args.destination, { permissions: req.body.permissions });
        if (!dest.ok) return `Error: ${dest.error}`;

        await fs.mkdir(path.dirname(dest.targetPath), { recursive: true });
        await fs.rename(source.targetPath, dest.targetPath);
        return `Successfully moved ${source.targetPath} to ${dest.targetPath}`;
    } catch(e) { return `Error moving file: ${e.message}`; }
  },
  run_terminal_command: async (args, req, toolId) => {
      const { spawnShellCommand } = require('../shell');
      const { spawnBackgroundTask } = require('./tasks');
      const shellType = req.body?.terminalShell || req.body?.shell;
      const root = getWorkspaceRoot(req);
      const chatId = getChatIdFromReq(req);
      let cwd = root;
      if (args.cwd) {
          const resolved = resolveInWorkspace(req, args.cwd, { permissions: req.body.permissions });
          if (!resolved.ok) return `Error: ${resolved.error}`;
          cwd = resolved.targetPath;
      }

      // Servers / watchers must run as tracked background tasks — otherwise they
      // block the turn and get swept as orphans when it ends (the "server dies /
      // can't be stopped" bug). Auto-promote long-running commands unless the
      // caller explicitly asked for a foreground run (is_background === false).
      let runInBackground = args.is_background === true;
      if (!runInBackground && args.is_background !== false) {
          try {
              const { looksLikeLongRunningCommand } = require('../utils/cursor-shell-tracker');
              if (looksLikeLongRunningCommand(args.command)) runInBackground = true;
          } catch (_) { /* ignore */ }
      }
      if (runInBackground) {
          const taskId = spawnBackgroundTask(args.command, cwd, null, shellType, 'agent', chatId);
          return `Server/long-running process started as a background task (ID: ${taskId}).\n`
              + `It keeps running after this turn and is listed under Running Tasks.\n`
              + `To stop it, use manage_running_tasks with action "kill" and this taskId, or the Running Tasks panel / stop button in the UI.`;
      }

      return new Promise((resolve) => {
          const child = spawnShellCommand(args.command, cwd, shellType);
          let output = '';
          
          if (toolId) {
              child.__deusCommand = args.command;
              child.__deusCwd = cwd;
              child.__deusStartTime = new Date().toISOString();
              child.__deusSource = 'agent';
              child.__deusChatId = chatId;
              global.activeToolProcesses.set(toolId, child);
              if (global.broadcastTaskWebSocket) {
                  global.broadcastTaskWebSocket('tool-started', {
                      toolCallId: toolId,
                      pid: child.pid,
                      command: args.command,
                      cwd,
                      startTime: child.__deusStartTime,
                      chatId,
                  });
                  global.broadcastTaskWebSocket('task-started', {
                      id: `agent-${toolId}`,
                      toolCallId: toolId,
                      pid: child.pid,
                      command: args.command,
                      cwd,
                      startTime: child.__deusStartTime,
                      status: 'running',
                      source: 'agent',
                      kind: 'agent',
                      chatId,
                  });
              }
          }

          const sendToFrontend = (data) => {
              const str = data.toString().replace(/\r?\n/g, '\r\n');
              output += str;
              
              if (toolId && global.broadcastTaskWebSocket) {
                  global.broadcastTaskWebSocket('tool-output', { toolCallId: toolId, output: str });
              }

              const terminalMod = require('./terminal');
              if (terminalMod && terminalMod.activeWebSockets) {
                  for (const ws of terminalMod.activeWebSockets) {
                      if (ws.readyState === 1) ws.send(str); // 1 = OPEN
                  }
              }
          };
          
          const terminalMod = require('./terminal');
          if (terminalMod && terminalMod.activeWebSockets) {
              const cmdStr = `\r\n\x1b[32m[Agent Executing]: ${args.command}\x1b[0m\r\n`;
              for (const ws of terminalMod.activeWebSockets) {
                   if (ws.readyState === 1) ws.send(cmdStr);
              }
          }

          child.stdout.on('data', sendToFrontend);
          child.stderr.on('data', sendToFrontend);
          child.on('error', (err) => sendToFrontend('\r\n[Error] ' + err.message));
          
          child.on('close', (code, signal) => {
              const closeStr = `\r\n\x1b[33m[Execution Finished with code ${code}]\x1b[0m\r\n`;
              if (terminalMod && terminalMod.activeWebSockets) {
                  for (const ws of terminalMod.activeWebSockets) {
                       if (ws.readyState === 1) ws.send(closeStr);
                  }
              }

              // Sweep accidental orphans (not explicit Start-Process / background)
              try {
                  const { killCommandThoroughly, isExplicitBackground } = require('../utils/cursor-shell-tracker');
                  if (!isExplicitBackground(args.command, args)) {
                      killCommandThoroughly(args.command, null);
                  }
              } catch (_) {}
              
              if (toolId) {
                  global.activeToolProcesses.delete(toolId);
                  if (global.broadcastTaskWebSocket) {
                      global.broadcastTaskWebSocket('tool-stopped', { toolCallId: toolId, code, signal, chatId });
                      global.broadcastTaskWebSocket('task-stopped', {
                          id: `agent-${toolId}`,
                          status: signal ? 'killed' : `exited with code ${code}`,
                          chatId,
                      });
                  }
              }

              if (signal === 'SIGTERM' || signal === 'SIGKILL') {
                  output += '\n[Process Killed by User]';
                  resolve(output.length > 5000 ? output.substring(0, 5000) + '... (truncated)' : output);
                  return;
              }

              let result = formatTerminalResult(output, code, args.command);
              resolve(result.length > 5000 ? result.substring(0, 5000) + '... (truncated)' : result);
          });
      });
  },
  manage_running_tasks: async (args, req) => {
      try {
          const chatId = getChatIdFromReq(req);
          if (args.action === 'list') {
              const { listRunningProcesses } = require('./tasks');
              const procs = listRunningProcesses(chatId);
              if (!procs.length) return 'No active running tasks for this chat.';
              let result = 'Running tasks (this chat):\n';
              for (const t of procs) {
                  result += `- ${t.id} | Status: ${t.status} | Command: ${t.command}\n`;
              }
              return result;
          } else if (args.action === 'kill') {
              if (!args.taskId) return 'Error: taskId is required to kill a task.';
              const { killProcessById, listRunningProcesses } = require('./tasks');
              const owned = listRunningProcesses(chatId).some(p => p.id === args.taskId);
              if (!owned && !(global.activeTasks && global.activeTasks.has(args.taskId) && global.activeTasks.get(args.taskId).chatId === chatId)) {
                  return `Error: Task ${args.taskId} not found in this chat.`;
              }
              const result = killProcessById(args.taskId);
              if (!result.ok) return `Error: ${result.error || 'Failed to kill task'}`;
              return `Successfully killed task ${args.taskId}`;
          }
          return 'Error: Invalid action.';
      } catch (e) {
          return `Error managing running tasks: ${e.message}`;
      }
  },
};

// Backward-compatible aliases → running tasks
availableFunctions.manage_background_tasks = (args, req) => availableFunctions.manage_running_tasks(args, req);
availableFunctions.manage_task = (args, req) => availableFunctions.manage_running_tasks(args, req);
// Cursor / alternate names → DEUS shell executor (used after user approves)
availableFunctions.shell = (args, req, toolId) => availableFunctions.run_terminal_command(args, req, toolId);
availableFunctions.run_command = (args, req, toolId) => availableFunctions.run_terminal_command(args, req, toolId);
availableFunctions.Shell = (args, req, toolId) => availableFunctions.run_terminal_command(args, req, toolId);

router.post('/', async (req, res) => {
    try {
        const { model, role, enableTools, permissions, allowedTools, activeFile, openFiles } = req.body;
        const messages = normalizeMessagesForApi(req.body.messages);
        const requestChatId = getChatIdFromReq(req);
        // Fresh user message: allow tools/runs again after a previous Stop
        try {
            const { clearChatCancelled } = require('./providers');
            if (requestChatId) clearChatCancelled(requestChatId);
            if (global.deusUserStoppedToolIds) global.deusUserStoppedToolIds.clear();
        } catch (_) {}

        // Fetch config to get dynamic roles
        const dataDir = path.join(__dirname, '../data');
        let customRoles = [];
        let configData = {};
        try {
            configData = JSON.parse(await fs.readFile(path.join(dataDir, 'config.json'), 'utf8'));
            if (configData.roles && Array.isArray(configData.roles)) customRoles = configData.roles;
        } catch(e) {}

        let systemPrompt = "You are a helpful AI coding assistant.";
        const matchedRole = customRoles.find(r => r.name === role);
        if (matchedRole) {
            systemPrompt = matchedRole.prompt || systemPrompt;
        } else if (role === 'Planner') {
             systemPrompt = "You are an expert Software Architect Planner. Analyze the user request, explore the files if needed, and output a detailed step-by-step plan. Do not write the final files, just plan.";
        } else if (role === 'Coder') {
             systemPrompt = "You are an expert AI Coder. Your job is to implement code. You have tools to read and write files directly. Write the files as requested. Always double check file paths.";
        } else if (role === 'Reviewer') {
             systemPrompt = "You are a senior Code Reviewer. Review the code, find bugs, and suggest improvements.";
        }

        const root = getWorkspaceRoot(req);

        if (permissions === 'system') {
            systemPrompt += "\n\nCRITICAL: You currently have FULL SYSTEM ACCESS. You can read, write, and execute commands anywhere on the computer using absolute paths (e.g. C:\\\\Users\\\\...). When the user asks to edit a file on their computer, use write_file/read_file with the full absolute path they provide.";
        } else {
            systemPrompt += `\n\nYou can read and write files inside the active workspace root:\n${root}\nUse relative paths from that root, or absolute paths under it. If the user asks about files outside this folder, tell them to open that folder via Open Project Folder or enable System access.`;
        }

        systemPrompt += `\n\nActive workspace root (absolute): ${root}`;
        systemPrompt += `\nWhen the user asks you to create or edit files, ALWAYS use the write_file / read_file / list_files tools — do not only describe the changes. Prefer editing real files on disk.`;

        let workspaceFiles = [];
        try {
            const getFiles = async (dir, base = '', depth = 0) => {
                if (depth > 3) return;
                const dirents = await fs.readdir(dir, { withFileTypes: true });
                for (const d of dirents) {
                    if (d.name.startsWith('.')) continue; // skip hidden
                    if (d.name === 'node_modules' || d.name === 'dist' || d.name === '.git') continue;
                    const rel = path.join(base, d.name);
                    if (d.isDirectory()) {
                        await getFiles(path.join(dir, d.name), rel, depth + 1);
                    } else {
                        workspaceFiles.push(rel.replace(/\\/g, '/'));
                    }
                }
            };
            await getFiles(root);
        } catch(e) {}
        
        if (workspaceFiles.length > 0) {
            systemPrompt += `\n\nWorkspace context: The current directory contains the following files:\n${workspaceFiles.slice(0, 100).join('\n')}${workspaceFiles.length > 100 ? '\n...and more.' : ''}`;
        } else {
            systemPrompt += `\n\nWorkspace context: The current directory is completely empty.`;
        }

        if (activeFile) {
            systemPrompt += `\n\nEditor context: The user currently has "${activeFile}" open and focused in the editor. When the user asks to edit or update a file without naming one, use this path with write_file.`;
            try {
                const activeResolved = resolveInWorkspace(req, activeFile, { permissions: permissions || 'workspace' });
                if (activeResolved.ok) {
                    const fileContent = await fs.readFile(activeResolved.targetPath, 'utf8');
                    const truncated = fileContent.length > 4000
                        ? fileContent.slice(0, 4000) + '\n...[truncated]'
                        : fileContent;
                    systemPrompt += `\n\nCurrent content of "${activeFile}":\n\`\`\`\n${truncated}\n\`\`\``;
                }
            } catch (e) { /* file may not exist yet */ }
        }
        if (Array.isArray(openFiles) && openFiles.length > 0) {
            systemPrompt += `\n\nOpen editor tabs: ${openFiles.join(', ')}`;
        }

        // Pro IDE always supports embedded trading charts (plugin toggle lives on Landing origin)
        const enabledPlugins = Array.isArray(req.body.plugins) ? req.body.plugins : [];
        if (enabledPlugins.includes('finance') || enabledPlugins.length === 0) {
            systemPrompt += `\n\n${FINANCE_PLUGIN_PROMPT}`;
        }

        const chatOptions = {
            model: model || 'llama3'
        };
        
        // Prefer per-request provider/keys from Pro IDE (synced from localStorage), fall back to config.json.
        let provider = req.body.provider || configData.provider || 'ollama';
        if (provider === 'local') provider = 'ollama';
        let apiKeys = { ...(configData.apiKeys || {}), ...(req.body.apiKeys || {}) };

        if (enableTools) {
            let activeTools = tools;
            if (Array.isArray(allowedTools)) {
                activeTools = tools.filter(t => allowedTools.includes(t.function.name));
            }
            // Ollama/local uses manual <tool> tags — native tools schema breaks its JSON parser.
            // Cursor SDK agents already have their own workspace tools — don't attach OpenAI tool schemas.
            if (provider !== 'ollama' && provider !== 'cursor') {
                chatOptions.tools = activeTools;
            }
            const toolNames = activeTools.map(t => t.function.name).join(', ');

            // Tell the model which terminal shell is active so it generates commands in the
            // right dialect (the frontend syncs the user's open shell). PowerShell 5.1, in
            // particular, does NOT support && / || — using them there is a hard error.
            const rawShell = String(req.body.terminalShell || req.body.shell || 'default').toLowerCase();
            const shellNorm = rawShell === 'default'
                ? (process.platform === 'win32' ? 'powershell' : 'bash')
                : (rawShell === 'git-bash' ? 'gitbash' : rawShell);
            const SHELL_GUIDANCE = {
                powershell: `ACTIVE TERMINAL SHELL: PowerShell (Windows).
- Chain commands with ';' — NEVER use '&&' or '||' (they are invalid in PowerShell 5.1 and cause a parser error).
- Run only if the previous step succeeded: "cmd1; if ($?) { cmd2 }".
- Use PowerShell/Windows syntax: $env:VAR (not export), Remove-Item (not rm -rf), New-Item, Copy-Item. Paths use backslashes or quotes.
- To activate a venv: .\\.venv\\Scripts\\Activate.ps1 . Prefer 'py -3 script.py' or 'python script.py'.`,
                cmd: `ACTIVE TERMINAL SHELL: CMD (Windows cmd.exe).
- Chain with '&&' (run on success) or '&' (always). Use CMD syntax: set VAR=val, del, rmdir /s /q, copy, move.
- To activate a venv: .venv\\Scripts\\activate.bat . Use 'python script.py'.`,
                wsl: `ACTIVE TERMINAL SHELL: WSL (Linux bash).
- Use Linux/bash syntax: '&&', '||', export VAR=val, rm -rf, cp, mv. Forward-slash paths.
- Python: 'python3 script.py'. Activate venv: source .venv/bin/activate.`,
                bash: `ACTIVE TERMINAL SHELL: Bash.
- Use bash syntax: '&&', '||', export, rm -rf, cp, mv. Forward-slash paths. 'python3' or 'python'.`,
                gitbash: `ACTIVE TERMINAL SHELL: Git Bash (Windows).
- Use bash syntax: '&&', '||', export, rm -rf. Forward-slash paths. Windows drives appear as /c/Users/... .`,
            };
            systemPrompt += `\n\n${SHELL_GUIDANCE[shellNorm] || SHELL_GUIDANCE.bash}\nAlways write terminal commands in the dialect of the ACTIVE shell above. If a command fails with a shell-syntax error (e.g. "The token '&&' is not a valid statement separator"), rewrite it for the active shell and try again.`;

            systemPrompt += `\n\nSERVERS & LONG-RUNNING PROCESSES:
- To start a server or any long-running process (flask run, python app.py, npm start/run dev, uvicorn, node server, http.server, watchers), call run_terminal_command with is_background: true. It then keeps running after your turn and appears under "Running Tasks".
- You CAN stop it yourself: call manage_running_tasks with action "list" to see running tasks, then action "kill" with the taskId. You are NOT powerless here — never tell the user you cannot stop a process; use manage_running_tasks.
- To check whether a server is up, prefer curl/Invoke-WebRequest against its URL rather than running the blocking server again. Do NOT re-run the same check command many times — run it once and report the result.
- The user can also stop any process from the Running Tasks panel (list-checks icon) in the toolbar.`;

            systemPrompt += `\n\nCRITICAL TOOL INSTRUCTION:
You act on the user's computer using these tools: ${toolNames}.
- You MUST explain what you are doing and your thought process BEFORE using a tool.
- You can explain your thought process using paragraphs, or inside <think>...</think> tags.
- DO NOT just tell the user what you will do. Actually perform the requested action using the tools.

SCOPE — DO ONLY WHAT WAS ASKED (very important):
- Perform ONLY the specific action the user requested. Do NOT add extra steps they did not ask for.
- If the user asks to CREATE, WRITE, or EDIT a file, ONLY write the file. Do NOT run, execute, test, compile, or open it afterwards.
- ONLY use run_terminal_command when the user EXPLICITLY asks to run, execute, launch, start, test, install, or build something. The words "create" / "make" / "write" a file are NOT a request to run it.
- Never chain run_terminal_command after write_file on your own initiative. Running code is a separate action that needs its own explicit request from the user.
- When in doubt about whether to run something, do NOT run it — finish the file and tell the user they can ask you to run it.

FILE EDITING:
- If asked to create/edit a file, use write_file with the COMPLETE file content.
- When the user asks to change file content (text, colors, formatting, logic), use write_file with the full updated file.
- Use plain text for filenames in your explanation — do NOT wrap filenames in markdown code blocks.
- If asked to search the web, look up current events, or find live information, use search_web with plain language only — never use dork operators (site:, inurl:, intitle:, filetype:, etc.).

TERMINAL FAILURES (only relevant when the user actually asked you to run something): Tool results may include [TERMINAL_ERROR], [MISSING_DEPENDENCY_DETECTED], and [Exit code: N]. Always read these markers — never ignore a non-zero exit code or dump raw terminal output to the user.
- When a command fails due to a missing executable or package, explain clearly in plain language what is missing and why the command failed.
- Propose a run_terminal_command to install the fix and wait for user approval (do not auto-run it).
- On Windows when Python is missing ("Python was not found", exit 9009, or "is not recognized"): suggest winget install Python.Python.3.12, or py -3 <script>, or python.org downloads.
- For missing pip packages: pip install <pkg>. For missing npm modules: npm install <pkg> or npm install for project deps.
- After a fix is installed, propose retrying the original command and wait for the user — do not retry automatically.
- Do NOT show raw ANSI escape codes or ASCII-art pyramids to the user — summarize the error and next steps instead.

IMPORTANT: If your model does not support native tool calls, you MUST emit a JSON block wrapped in <tool> tags to execute a tool.
Example:
<tool>
{"name": "write_file", "arguments": {"path": "hello.py", "content": "print('hello')"}}
</tool>

DO NOT output conversational filler after the tool block. Output the <tool> block immediately after your thought process.`;
        }

        const msgs = [{ role: 'system', content: systemPrompt }, ...messages];
        chatOptions.messages = normalizeMessagesForApi(msgs);

        let currentResponse;
        let isStreaming = req.body.stream === true;

        if (isStreaming) {
            res.setHeader('Content-Type', 'application/x-ndjson');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
        }

        const streamChunk = (content) => {
            if (!isStreaming || res.writableEnded) return;
            try {
                res.write(JSON.stringify({ type: 'chunk', content }) + '\n');
            } catch (e) { /* client disconnected */ }
        };

        const lastMsg = messages[messages.length - 1];
        if (req.body.executingTools && lastMsg && lastMsg.role === 'assistant' && lastMsg.tool_calls?.length) {
            currentResponse = { message: { ...lastMsg, tool_calls: lastMsg.tool_calls.map(normalizeToolCall) } };
            msgs.pop(); // Remove it from msgs so we don't duplicate it when msgs.push(currentResponse.message) happens
        } else {
            if (provider === 'ollama') {
                chatOptions.messages = prepareMessagesForOllama(msgs);
                try {
                    if (isStreaming) {
                        chatOptions.stream = true;
                        const stream = await ollama.chat(chatOptions);
                        currentResponse = { message: { role: 'assistant', content: '', tool_calls: [] } };
                        for await (const chunk of stream) {
                            const content = chunk.message?.content || '';
                            currentResponse.message.content += content;
                            streamChunk(content);
                        }
                    } else {
                        currentResponse = await ollama.chat(chatOptions);
                    }
                } catch (ollamaErr) {
                    const msg = ollamaErr.message || 'Ollama request failed';
                    console.warn('[ollama] Stream error:', msg, '| Content so far:', (currentResponse?.message?.content || '').substring(0, 100));
                    if (isStreaming) {
                        const info = humanizeProviderError(ollamaErr, 'ollama');
                        const existingText = currentResponse?.message?.content ? currentResponse.message.content.trim() : '';
                        if (existingText) {
                            // Model responded with real content before the error — keep the content clean
                            // Only append error info, don't mark the whole message as isError
                            currentResponse.message.content = existingText;
                            streamChunk('');
                        } else {
                            currentResponse.message.content = formatErrorForChat(info);
                            currentResponse.message.isError = true;
                            currentResponse.message.errorInfo = info;
                            streamChunk('\n\n' + formatErrorForChat(info));
                        }
                        sendStreamFinish(res, { message: currentResponse.message });
                        return;
                    }
                    const info = humanizeProviderError(ollamaErr, 'ollama');
                    return res.status(503).json({
                        error: info.detail || msg,
                        errorInfo: info,
                        message: { role: 'assistant', content: formatErrorForChat(info), isError: true, errorInfo: info }
                    });
                }
            } else {
                const { callAI } = require('./providers');
                let onChunk;
                if (isStreaming) {
                    onChunk = (text, partialTool) => {
                        if (partialTool) {
                            try {
                                res.write(JSON.stringify({ type: 'tool_chunk', tool: partialTool }) + '\n');
                            } catch (e) {}
                        } else if (text) {
                            streamChunk(text);
                        }
                    };
                }
                try {
                    const aiMsg = await callAI(
                        provider,
                        chatOptions.model,
                        apiKeys,
                        systemPrompt,
                        messages,
                        chatOptions.tools,
                        onChunk,
                        {
                            cwd: root,
                            chatId: requestChatId,
                            agentId: req.body.cursorAgentId || null,
                            autoApproveFiles: !!req.body.autoApproveFiles,
                            autoApprove: !!req.body.autoApprove,
                        }
                    );
                    currentResponse = { message: aiMsg };
                    if (aiMsg?.stoppedByUser) {
                        if (isStreaming) {
                            sendStreamFinish(res, { message: aiMsg });
                        } else {
                            res.json({ message: aiMsg });
                        }
                        return;
                    }
                } catch (providerErr) {
                    const msg = providerErr.message || 'AI provider request failed';
                    if (isStreaming) {
                        sendStreamError(res, providerErr, null, provider);
                        return;
                    }
                    const info = humanizeProviderError(providerErr, provider);
                    return res.status(503).json({
                        error: info.detail || msg,
                        errorInfo: info,
                        message: { role: 'assistant', content: formatErrorForChat(info), isError: true, errorInfo: info }
                    });
                }
            }
        }

        let finalResponse = currentResponse;
        let iterations = 0;
        let allToolCalls = [];

        // Manual tool parser fallback
        const parseOneToolTag = (content) => {
            const tagMatch = content.match(/<tool>\s*/i);
            if (!tagMatch) return null;
            const afterTag = tagMatch.index + tagMatch[0].length;
            const closeIdx = content.indexOf('</tool>', afterTag);
            let jsonStr;
            let fullMatch;
            if (closeIdx >= 0) {
                jsonStr = content.slice(afterTag, closeIdx).trim();
                fullMatch = content.slice(tagMatch.index, closeIdx + '</tool>'.length);
            } else {
                const braceIdx = content.indexOf('{', afterTag);
                if (braceIdx < 0) return null;
                jsonStr = extractBalancedJson(content, braceIdx);
                if (!jsonStr) return null;
                fullMatch = content.slice(tagMatch.index);
            }
            const braceStart = jsonStr.indexOf('{');
            if (braceStart >= 0) {
                const balanced = extractBalancedJson(jsonStr, braceStart);
                if (balanced) jsonStr = balanced;
            }
            try {
                const parsed = tryParseToolJson(jsonStr);
                if (parsed) {
                    return { parsed, fullMatch };
                }
            } catch (e) { /* ignore */ }
            return null;
        };

        const parseManualTools = (resMsg) => {
            if (!resMsg || !resMsg.content || !enableTools) return;
            let match;
            
            // 1. Check for <tool> tags (supports multiple + nested JSON)
            while (true) {
                const one = parseOneToolTag(resMsg.content);
                if (!one) break;
                if (!resMsg.tool_calls) resMsg.tool_calls = [];
                resMsg.tool_calls.push({
                    function: { name: one.parsed.name, arguments: one.parsed.arguments },
                    id: 'call_' + Math.random().toString(36).substring(2, 10),
                    isManual: true
                });
                resMsg.content = resMsg.content.replace(one.fullMatch, `\n[Executed Tool: ${one.parsed.name}]\n`);
            }

            // 2. Check for deus-web-search blocks (landing chat compatibility)
            const webSearchMatch = resMsg.content.match(/```deus-web-search\s*\n([\s\S]*?)\n```/i);
            if (webSearchMatch) {
                try {
                    let query = webSearchMatch[1].trim();
                    try {
                        const parsed = JSON.parse(query);
                        if (parsed.query) query = parsed.query;
                    } catch (_) {}
                    if (!resMsg.tool_calls) resMsg.tool_calls = [];
                    resMsg.tool_calls.push({
                        function: { name: 'search_web', arguments: { query } },
                        id: 'call_' + Math.random().toString(36).substring(2, 10),
                        isManual: true
                    });
                    resMsg.content = resMsg.content.replace(webSearchMatch[0], '\n[Searching the web…]\n');
                } catch (e) {}
            }

            // 3. Check for markdown json blocks that look like tool calls
            const regex = /```(?:json)?\s*(\{[\s\S]*?"name"\s*:\s*".*?\}?)\s*```/s;
            while ((match = resMsg.content.match(regex))) {
                try {
                    const jsonStr = match[1].trim();
                    const parsed = JSON.parse(jsonStr);
                    if (parsed.name && parsed.arguments) {
                        if (!resMsg.tool_calls) resMsg.tool_calls = [];
                        resMsg.tool_calls.push({ function: { name: parsed.name, arguments: parsed.arguments }, id: 'call_' + Math.random().toString(36).substring(2, 10), isManual: true });
                        resMsg.content = resMsg.content.replace(match[0], `\n[Executed Tool: ${parsed.name}]\n`);
                    } else {
                        break;
                    }
                } catch(e) {
                    break;
                }
            }

            // 3. Check for raw code blocks with a filename
            const codeBlockRegex = /```(?:[a-zA-Z0-9_\-\.]+)?\n([\s\S]*?)```/g;
            let codeMatch;
            while ((codeMatch = codeBlockRegex.exec(resMsg.content))) {
                const fullMatch = codeMatch[0];
                if (fullMatch.includes('"name":') && fullMatch.includes('"arguments":')) continue; // Skip json tool blocks

                const code = codeMatch[1];
                const lines = code.trim().split('\n');
                let filename = null;
                
                // Try to find filename in first line comment
                if (lines[0].startsWith('#') || lines[0].startsWith('//') || lines[0].startsWith('/*') || lines[0].startsWith('<!--')) {
                    const firstLineMatch = lines[0].match(/([a-zA-Z0-9_\-\.\/]+\.[a-zA-Z0-9]+)/);
                    if (firstLineMatch) {
                        filename = firstLineMatch[1];
                    }
                }
                
                // Try to find filename in the text preceding the code block
                if (!filename) {
                    const beforeText = resMsg.content.substring(0, codeMatch.index);
                    const beforeMatch = beforeText.match(/(?:in|as|to|file)\s+`?([a-zA-Z0-9_\-\.\/]+\.[a-zA-Z0-9]+)`?/i);
                    if (beforeMatch) {
                        filename = beforeMatch[1];
                    }
                }

                // Use active editor file when user asks to edit without naming a path
                if (!filename && activeFile) {
                    filename = activeFile.split(/[/\\]/).pop();
                }
                if (!filename && Array.isArray(openFiles) && openFiles.length === 1) {
                    filename = openFiles[0].split(/[/\\]/).pop();
                }
                if (!filename) {
                    const lastUser = [...messages].reverse().find(m => m.role === 'user');
                    if (lastUser && lastUser.content) {
                        const userFileMatch = lastUser.content.match(/([a-zA-Z0-9_\-\.\/]+\.[a-zA-Z0-9]+)/);
                        if (userFileMatch) filename = userFileMatch[1];
                    }
                }
                
                if (filename) {
                    if (!resMsg.tool_calls) resMsg.tool_calls = [];
                    if (!allowedTools || allowedTools.includes('write_file')) {
                        resMsg.tool_calls.push({ 
                            function: { name: 'write_file', arguments: { path: filename, content: code.replace(/\r\n/g, '\n') } },
                            id: 'call_' + Math.random().toString(36).substring(2, 10)
                        });
                    }
                }
            }
        };

        if (!req.body.executingTools) {
            parseManualTools(currentResponse.message);
            const lastUser = [...messages].reverse().find(m => m.role === 'user');
            const wantsFileEdit = lastUser && /\b(edit|update|change|modify|fix|make|red|color|print|add|remove|rewrite|ensure)\b/i.test(lastUser.content);
            const tools = currentResponse.message.tool_calls || [];
            const hasWrite = tools.some(t => t.function?.name === 'write_file');
            if (provider === 'ollama' && wantsFileEdit && activeFile && !hasWrite && tools.some(t => t.function?.name === 'run_terminal_command')) {
                try {
                    const repairOpts = {
                        model: model || 'llama3',
                        messages: prepareMessagesForOllama([
                            ...msgs,
                            { role: 'assistant', content: currentResponse.message.content || '' },
                            { role: 'user', content: `You tried to run the script without updating the file. The user wants to CHANGE "${activeFile}". Emit ONLY a write_file <tool> block with the COMPLETE updated file content (include ANSI color codes if needed). Do not use run_terminal_command.` }
                        ])
                    };
                    const repaired = await ollama.chat(repairOpts);
                    parseManualTools(repaired.message);
                    if (repaired.message.tool_calls?.some(t => t.function?.name === 'write_file')) {
                        currentResponse = repaired;
                        if (isStreaming) {
                    streamChunk('\n\n*Preparing file edit...*\n');
                }
                    }
                } catch (e) {
                    console.warn('write_file repair pass failed:', e.message);
                }
            }
        }

        while (currentResponse.message.tool_calls && currentResponse.message.tool_calls.length > 0 && iterations < 5) {
            // Generate diffs for write_file if needed
            for (const tool of currentResponse.message.tool_calls) {
                if (tool.function.name === 'write_file' && !tool.diff) {
                    let args = tool.function.arguments;
                    if (typeof args === 'string') {
                        try { args = JSON.parse(args); } catch(e) {}
                    }
                    if (args && args.path && args.content) {
                        try {
                            const fs = require('fs').promises;
                            const diff = require('diff');
                            const root = getWorkspaceRoot(req);
                            let targetPath = path.resolve(root, args.path);
                            if (path.isAbsolute(args.path)) targetPath = path.resolve(args.path);
                            const oldContent = await fs.readFile(targetPath, 'utf8');
                            tool.originalContent = oldContent;
                            if (oldContent !== args.content) {
                                tool.diff = diff.diffLines(oldContent, args.content);
                            }
                        } catch(e) {
                            // File doesn't exist — treat as new file (all additions)
                            tool.originalContent = '';
                        }
                    }
                }
            }

            const FILE_WRITE_NAMES = ['write_file', 'write_to_file', 'replace_file_content', 'multi_replace_file_content', 'write'];
            const SYSTEM_RUN_NAMES = [
                'run_terminal_command', 'run_command', 'shell',
                'create_folder', 'delete_file', 'move_file',
                'manage_running_tasks', 'manage_background_tasks', 'manage_task',
            ];
            const autoApproveFiles = !!req.body.autoApproveFiles;
            // Per-tool approval rules (file writes can be unlocked via "כן לכל הזמן")
            const needsManualApproval = currentResponse.message.tool_calls.some((t) => {
                const n = t.function?.name;
                if (FILE_WRITE_NAMES.includes(n)) return !autoApproveFiles;
                if (SYSTEM_RUN_NAMES.includes(n) || n === 'search_web') return true;
                return !req.body.autoApprove;
            });
            if (needsManualApproval && !req.body.executingTools) {
                if (isStreaming) {
                    for (const tool of currentResponse.message.tool_calls) {
                        if (FILE_WRITE_NAMES.includes(tool.function?.name)) {
                            // Stage temp pending file so user can review/edit before commit
                            try {
                                let args = tool.function.arguments;
                                if (typeof args === 'string') {
                                    try { args = JSON.parse(args); } catch (_) { args = {}; }
                                }
                                if (args && (args.path || args.TargetFile) && (args.content != null || args.fileText != null || args.CodeContent != null)) {
                                    const { stagePendingWrite } = require('../utils/pending-writes');
                                    const rel = args.path || args.TargetFile;
                                    const content = args.content ?? args.fileText ?? args.CodeContent ?? '';
                                    const resolved = resolveInWorkspace(req, rel, { permissions: req.body.permissions });
                                    if (resolved.ok) {
                                        let originalContent = null;
                                        let existed = false;
                                        try {
                                            originalContent = await require('fs').promises.readFile(resolved.targetPath, 'utf8');
                                            existed = true;
                                        } catch (_) {}
                                        const pendingId = tool.id || `pw-${Date.now().toString(36)}`;
                                        const entry = await stagePendingWrite({
                                            id: pendingId,
                                            chatId: getChatIdFromReq(req),
                                            targetPath: resolved.targetPath,
                                            relPath: rel,
                                            content,
                                            backup: { targetPath: resolved.targetPath, originalContent, existed },
                                        });
                                        tool.pendingWriteId = entry.id;
                                        tool.pendingTempPath = entry.tempPath;
                                    }
                                }
                            } catch (stageErr) {
                                console.warn('Failed to stage pending write:', stageErr.message);
                            }
                            res.write(JSON.stringify({ type: 'tool_preview', tool }) + '\n');
                            res.write(JSON.stringify({ type: 'pending-write', tool }) + '\n');
                        }
                    }
                }
                msgs.push(currentResponse.message);
                allToolCalls.push(...currentResponse.message.tool_calls);
                finalResponse = currentResponse;
                break;
            }

            msgs.push(currentResponse.message);
            
            // Collect tool calls for the frontend
            allToolCalls.push(...currentResponse.message.tool_calls);
            
            // Sequential approvals: run one approved tool at a time unless every remaining
            // tool is already approved (Approve all) — then run them all in order.
            const toolNeedsApproval = (t) => {
                const n = t.function?.name;
                const isFileWrite = FILE_WRITE_NAMES.includes(n);
                const isSystemRun = SYSTEM_RUN_NAMES.includes(n) || n === 'search_web';
                return isFileWrite ? !autoApproveFiles : (isSystemRun || !req.body.autoApprove);
            };
            const awaitingUser = currentResponse.message.tool_calls.filter(
                (t) => t.result === undefined && toolNeedsApproval(t) && t.userAction !== 'approved'
            );
            const runAllApproved = req.body.executingTools && awaitingUser.length === 0;
            let ranOneApprovedThisPass = false;
            for (const tool of currentResponse.message.tool_calls) {
                // User hit Stop — do not start/continue more tools
                if (requestChatId && global.deusCancelledChats?.has(String(requestChatId))) {
                    tool.result = tool.result ?? 'Error: Stopped by user.';
                    break;
                }
                const funcName = tool.function.name;
                
                if (tool.result !== undefined) {
                    if (tool.isManual) {
                        msgs.push({
                            role: 'user',
                            content: `[System Tool Execution Result for ${funcName}]:\n${tool.result}`
                        });
                    } else {
                        msgs.push({
                            role: 'tool',
                            content: tool.result,
                            name: funcName,
                            tool_call_id: tool.id
                        });
                    }
                    continue;
                }

                const requiresApproval = toolNeedsApproval(tool);

                if (req.body.executingTools && requiresApproval) {
                    if (tool.userAction !== 'approved') {
                        // Still waiting for this tool — do not run yet
                        continue;
                    }
                    if (ranOneApprovedThisPass && !runAllApproved) {
                        // One command at a time — leave the rest for the next approval
                        continue;
                    }
                }

                const funcToCall = availableFunctions[funcName];
                if (funcToCall) {
                    let args = tool.function.arguments;
                    if (typeof args === 'string') {
                        try { args = JSON.parse(args); } catch (e) { console.error('Failed to parse args', args); }
                    }
                    let result;
                    try {
                        result = await funcToCall(args, req, tool.id);
                    } catch (toolErr) {
                        result = `Error executing ${funcName}: ${toolErr.message}`;
                    }
                    tool.result = result;
                    if (req.body.executingTools && requiresApproval && tool.userAction === 'approved') {
                        ranOneApprovedThisPass = true;
                    }
                    if (tool.isManual) {
                        msgs.push({
                            role: 'user',
                            content: `[System Tool Execution Result for ${funcName}]:\n${result}`
                        });
                    } else {
                        msgs.push({
                            role: 'tool',
                            content: result,
                            name: funcName,
                            tool_call_id: tool.id
                        });
                    }
                }
            }

            // Pause: still waiting for user, OR more approved tools left to run next round
            const stillAwaitingApproval = currentResponse.message.tool_calls.some((t) => {
                if (t.result !== undefined) return false;
                return toolNeedsApproval(t) && t.userAction !== 'approved';
            });
            const stillNeedExecution = currentResponse.message.tool_calls.some((t) => {
                if (t.result !== undefined) return false;
                return toolNeedsApproval(t) && t.userAction === 'approved';
            });
            if (stillAwaitingApproval || stillNeedExecution) {
                finalResponse = currentResponse;
                break;
            }

            const nextChatOptions = {
                model: model || 'llama3',
                messages: provider === 'ollama'
                    ? prepareMessagesForOllama(msgs)
                    : normalizeMessagesForApi(msgs)
            };
            if (enableTools && provider !== 'ollama') {
                nextChatOptions.tools = tools;
            }
            
            const executedManualOnly = provider === 'ollama' &&
                currentResponse.message.tool_calls.every(t => t.isManual || t.result !== undefined);

            if (provider === 'ollama' && (executedManualOnly || req.body.executingTools)) {
                const executed = currentResponse.message.tool_calls.filter(t => t.result !== undefined);
                const prior = (currentResponse.message.content || '').trim();
                const summary = buildToolResultSummary(executed);
                const completionContent = prior && !prior.includes('[Executed Tool:')
                    ? `${prior}\n\n${summary}`
                    : summary;
                currentResponse = {
                    message: {
                        role: 'assistant',
                        content: completionContent,
                        tool_calls: []
                    }
                };
                if (isStreaming) {
                    streamChunk(completionContent);
                }
                finalResponse = currentResponse;
                iterations++;
            } else if (provider === 'ollama') {
                try {
                    if (isStreaming) {
                        nextChatOptions.stream = true;
                        const stream = await ollama.chat(nextChatOptions);
                        currentResponse = { message: { role: 'assistant', content: '', tool_calls: [] } };
                        for await (const chunk of stream) {
                            const content = chunk.message?.content || '';
                            currentResponse.message.content += content;
                            streamChunk(content);
                        }
                    } else {
                        currentResponse = await ollama.chat(nextChatOptions);
                    }
                } catch (ollamaErr) {
                    console.warn('[ollama] Tool follow-up error:', ollamaErr.message);
                    const info = humanizeProviderError(ollamaErr, 'ollama');
                    const existingText = currentResponse?.message?.content ? currentResponse.message.content.trim() : '';
                    if (existingText) {
                        // Keep the real content, don't mark as error
                        currentResponse.message.tool_calls = [];
                    } else {
                        currentResponse = {
                            message: {
                                role: 'assistant',
                                content: formatErrorForChat(info),
                                isError: true,
                                errorInfo: info,
                                tool_calls: []
                            }
                        };
                        if (isStreaming) streamChunk('\n\n' + formatErrorForChat(info));
                    }
                    finalResponse = currentResponse;
                    break;
                }
            } else {
                const { callAI } = require('./providers');
                // for callAI, we don't pass the system message in the messages array, we pass it separately
                // but our msgs array has the system message at index 0. We can just slice it out if we want, 
                // but our providers adapter already filters or uses it properly? Wait, msgs has {role: 'system'}. 
                // Let's filter out system message from msgs before passing to callAI, because callAI expects standard messages + systemPrompt parameter.
                const filteredMsgs = msgs.filter(m => m.role !== 'system');
                let onChunk;
                if (isStreaming) {
                    onChunk = (text, partialTool) => {
                        if (partialTool) {
                            res.write(JSON.stringify({ type: 'tool_chunk', tool: partialTool }) + '\n');
                        } else if (text) {
                            res.write(JSON.stringify({ type: 'chunk', content: text }) + '\n');
                        }
                    };
                }
                try {
                    const aiMsg = await callAI(
                        provider,
                        nextChatOptions.model,
                        apiKeys,
                        systemPrompt,
                        filteredMsgs,
                        nextChatOptions.tools,
                        onChunk,
                        {
                            cwd: root,
                            chatId: getChatIdFromReq(req),
                            agentId: req.body.cursorAgentId || null,
                            autoApproveFiles: !!req.body.autoApproveFiles,
                            autoApprove: !!req.body.autoApprove,
                        }
                    );
                    currentResponse = { message: aiMsg };
                } catch (providerErr) {
                    const info = humanizeProviderError(providerErr, provider);
                    const partialText = providerErr.partialText ? providerErr.partialText + '\n\n' : '';
                    currentResponse = {
                        message: {
                            role: 'assistant',
                            content: partialText + formatErrorForChat(info),
                            isError: true,
                            errorInfo: info,
                            tool_calls: []
                        }
                    };
                    if (isStreaming) streamChunk('\n\n' + formatErrorForChat(info));
                    finalResponse = currentResponse;
                    break;
                }
            }
            
            parseManualTools(currentResponse.message);
            finalResponse = currentResponse;
            iterations++;
            req.body.executingTools = false; // Reset so next AI response pauses if it has tools
        }

        if (allToolCalls.length > 0) {
            for (const tool of allToolCalls) {
                if (tool.function && typeof tool.function.arguments === 'object') {
                    tool.function.arguments = JSON.stringify(tool.function.arguments);
                }
            }
            finalResponse.tool_calls = allToolCalls;
            if (finalResponse.message) {
                finalResponse.message.tool_calls = allToolCalls;
            }
        }

        if (process.env.DEUS_DEBUG) {
            console.log('Sending finalResponse tool_calls:', allToolCalls.map(t => t.function?.name).join(', '));
        }

        if (supportsQuotaTracking(provider, apiKeys[provider])) {
            const apiKey = apiKeys[provider] || '';
            if (apiKey) {
                const usageSummary = recordUsage(apiKey, {
                    provider,
                    model: chatOptions.model
                });
                finalResponse.usage = usageSummary;
            }
        }
        
        // After the AI turn: close leftover agent shells that weren't explicitly backgrounded
        try {
            const { cleanupFinishedAgentProcesses } = require('../utils/cursor-shell-tracker');
            cleanupFinishedAgentProcesses(getChatIdFromReq(req));
        } catch (_) {}

        // Safeguard: strip stale error flags from successful responses.
        // If the message has real content and wasn't intentionally marked as an error
        // by a catch block, clear the error fields to prevent false error cards in the UI.
        const outMsg = finalResponse.message || finalResponse;
        if (outMsg && outMsg.content && !outMsg.content.startsWith('### ⚠️') && outMsg.isError) {
            delete outMsg.isError;
            delete outMsg.errorInfo;
        }

        if (isStreaming) {
            sendStreamFinish(res, { message: outMsg, usage: finalResponse.usage });
        } else {
            res.json(finalResponse);
        }
    } catch (error) {
        console.error('Chat API error:', error);
        const info = humanizeProviderError(error, req.body?.provider || '');
        if (!res.headersSent) {
            res.status(500).json({
                error: info.detail || info.title,
                errorInfo: info,
                message: { role: 'assistant', content: formatErrorForChat(info), isError: true, errorInfo: info }
            });
        } else {
            sendStreamError(res, error, null, req.body?.provider || '');
        }
    }
});

router.post('/stop-tool', (req, res) => {
    const { toolCallId } = req.body;
    if (!toolCallId) return res.status(400).json({ error: 'toolCallId required' });

    try {
        const { killProcessById } = require('./tasks');
        // Prefer agent- prefixed id used by the process manager
        let result = killProcessById(`agent-${toolCallId}`);
        if (!result.ok) result = killProcessById(toolCallId);
        if (!result.ok) return res.status(result.status || 404).json({ error: result.error || 'Process not found' });
        return res.json({ success: true, message: 'Process stopped' });
    } catch (e) {
        return res.status(500).json({ error: 'Failed to kill process: ' + e.message });
    }
});

/**
 * Full Stop: cancel Cursor run + kill all shell/tool processes for this chat.
 * Frontend AbortController alone does NOT stop OS processes or Cursor tools.
 */
router.post('/stop', async (req, res) => {
    const chatId = req.body?.chatId || getChatIdFromReq(req) || null;
    if (!global.deusCancelledChats) global.deusCancelledChats = new Set();
    if (chatId) global.deusCancelledChats.add(String(chatId));

    let cursorCancel = { ok: false };
    try {
        const { cancelCursorRun } = require('./providers');
        cursorCancel = await cancelCursorRun(chatId || 'default');
    } catch (e) {
        cursorCancel = { ok: false, error: e.message };
    }

    let killResults = [];
    try {
        const { killAllForChat } = require('./tasks');
        // forceAll: don't skip orphans / chatId mismatches (root cause of Stop doing nothing)
        killResults = killAllForChat(chatId, { forceAll: true });
    } catch (e) {
        return res.status(500).json({ error: e.message, cursorCancel });
    }

    // Second sweep a moment later — Start-Process children can appear late
    setTimeout(() => {
        try {
            const { killAllForChat } = require('./tasks');
            killAllForChat(chatId, { forceAll: true });
        } catch (_) {}
    }, 800);

    res.json({
        success: true,
        chatId,
        cursorCancel,
        killed: killResults.filter(r => r.ok).length,
        results: killResults,
    });
});

// One-shot idea generator — uses the connected provider to produce a fresh prompt idea.
// Does NOT touch any saved chat (isolated, ephemeral).
router.post('/generate-idea', async (req, res) => {
    try {
        let { provider, model, apiKeys } = req.body || {};
        // Fall back to the saved config so the button works even when the client
        // didn't send a key for the connected provider (e.g. key only in config.json).
        try {
            const cfgRaw = await require('fs').promises.readFile(require('path').join(__dirname, '../data/config.json'), 'utf8');
            const cfg = JSON.parse(cfgRaw);
            provider = provider || cfg.provider || 'ollama';
            model = model || cfg.defaultModel;
            const merged = { ...(cfg.apiKeys || {}) };
            for (const [k, v] of Object.entries(apiKeys || {})) { if (v) merged[k] = v; }
            apiKeys = merged;
        } catch (_) {
            provider = provider || 'ollama';
            apiKeys = apiKeys || {};
        }
        const { callAI } = require('./providers');
        const systemPrompt = 'You are a creative software project idea generator for a coding IDE. '
            + 'Output EXACTLY ONE short, specific, buildable project idea phrased as an imperative instruction '
            + '(e.g. "Build a ...", "Create a ..."). No preamble, no numbering, no quotes, under 22 words. '
            + 'Vary the domain, language and tech each time; be fresh and non-obvious.';
        const seed = Math.random().toString(36).slice(2, 8);
        const messages = [{ role: 'user', content: `Give me one unique coding project idea. Randomness seed: ${seed}. Respond with ONLY the idea.` }];
        const aiMsg = await callAI(provider, model, apiKeys, systemPrompt, messages, [], null, { chatId: 'idea-gen' });
        let idea = String(aiMsg?.content || '').trim();
        // Strip leading list markers / quotes and keep the first line only
        idea = idea.replace(/^["'`\s\-\*\d\.\)]+/, '').replace(/["'`]+$/, '').split('\n')[0].trim();
        if (!idea) return res.status(502).json({ error: 'No idea generated' });
        res.json({ idea });
    } catch (e) {
        const info = humanizeProviderError(e, req.body?.provider || '');
        res.status(500).json({ error: info.title || e.message, detail: info.detail });
    }
});

module.exports = router;
