import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

self.MonacoEnvironment = {
  getWorker(_, label) {
    if (label === 'json') return new jsonWorker();
    if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
    if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();
    if (label === 'typescript' || label === 'javascript') return new tsWorker();
    return new editorWorker();
  },
};

loader.config({ monaco });

/** Monaco cancels in-flight language work on setModel/dispose — not an app bug. */
const isMonacoCanceled = (reason) => {
  if (!reason) return false;
  if (reason.name === 'Canceled' || reason.name === 'CancellationError') return true;
  const msg = String(reason.message || reason);
  return msg === 'Canceled' || msg === 'Canceled: Canceled';
};

if (typeof window !== 'undefined' && !window.__deusMonacoCancelGuard) {
  window.__deusMonacoCancelGuard = true;
  window.addEventListener('unhandledrejection', (event) => {
    if (isMonacoCanceled(event.reason)) {
      event.preventDefault();
    }
  });
}

export { monaco };
