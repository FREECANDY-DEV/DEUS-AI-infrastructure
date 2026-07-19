/**
 * Quick sanity checks for notebook page-content parsing helpers.
 * Run: node landing/notebook/generation-self-test.mjs
 */

const extractFromDeusActions = (text) => {
  const m = text.match(/```deus-actions\s*([\s\S]*?)```/i);
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]);
    const edit = (parsed.actions || []).find(a => a.type === 'edit_note');
    return edit || null;
  } catch {
    return null;
  }
};

const unescapeGemmaString = (s) => String(s || '')
    .replace(/\\n/g, '\n')
    .replace(/\\"/g, '"')
    .replace(/\\t/g, '\t')
    .replace(/\\\\/g, '\\');

const extractGemmaLooseEditNote = (text) => {
  if (!text || !/edit_note\s*:/i.test(text)) return null;
  const block = text.trim();
  const target = block.match(/target\s*:\s*"((?:\\.|[^"\\])*)"/i)?.[1];
  if (!target) return null;
  const contentQuoted = block.match(/content\s*:\s*"((?:\\.|[^"\\])*)"/is);
  const content = contentQuoted ? unescapeGemmaString(contentQuoted[1]) : null;
  if (!content || content.length < 40) return null;
  return { type: 'edit_note', target: unescapeGemmaString(target), content };
};

const extractEditNoteFromMalformedActionsBlock = (text) => {
  if (!text || !/"type"\s*:\s*"edit_note"/i.test(text)) return null;
  const target = text.match(/"target"\s*:\s*"((?:\\.|[^"\\])*)"/i)?.[1]
    || text.match(/"title"\s*:\s*"((?:\\.|[^"\\])*)"/i)?.[1];
  if (!target) return null;
  const book = text.match(/"book"\s*:\s*"((?:\\.|[^"\\])*)"/i)?.[1];
  const contentKey = text.match(/"content(?:__)?"\s*:\s*"/i);
  if (!contentKey) return null;
  const contentStart = contentKey.index + contentKey[0].length;
  const afterContent = text.slice(contentStart);
  const actionClose = afterContent.search(/\r?\n\s*\}/);
  let content = (actionClose >= 0 ? afterContent.slice(0, actionClose) : afterContent).trimEnd();
  if (content.endsWith('"')) content = content.slice(0, -1);
  content = unescapeGemmaString(content);
  if (content.length < 40) return null;
  return { type: 'edit_note', target: unescapeGemmaString(target), book: book ? unescapeGemmaString(book) : undefined, content };
};

const parsePageContentFromAi = (text, page, bookName) => {
  let edit = extractFromDeusActions(text);
  if (edit) {
    if (!edit.target) edit.target = edit.title || page.title;
    if (!edit.book) edit.book = bookName;
    return edit;
  }
  edit = extractGemmaLooseEditNote(text);
  if (edit) {
    if (!edit.book) edit.book = bookName;
    return edit;
  }
  edit = extractEditNoteFromMalformedActionsBlock(text);
  if (edit) {
    if (!edit.target) edit.target = page.title;
    if (!edit.book) edit.book = bookName;
    return edit;
  }
  const mdMatch = text.match(/```(?:markdown|md)?\s*([\s\S]*?)```/i);
  let content = mdMatch ? mdMatch[1].trim() : text.trim();
  if (content.length > 100 && !/\{\s*"actions"\s*:/.test(content)) {
    if (!content.startsWith('#')) content = `# ${page.title}\n\n${content}`;
    return { type: 'edit_note', target: page.title, book: bookName, content };
  }
  return null;
};

const page = { title: '🔑 Brute-Forcing Secrets', group: 'Advanced' };
const bookName = 'ffuf Master Guide';

const samples = [
  {
    name: 'deus-actions json',
    text: 'Here you go:\n```deus-actions\n{"actions":[{"type":"edit_note","target":"🔑 Brute-Forcing Secrets","book":"ffuf Master Guide","content":"# 🔑 Brute-Forcing Secrets\\n\\n## Overview\\nContent here."}]}\n```',
    expectTarget: '🔑 Brute-Forcing Secrets'
  },
  {
    name: 'title field instead of target',
    text: '```deus-actions\n{"actions":[{"type":"edit_note","title":"🔑 Brute-Forcing Secrets","content":"# Title\\n\\nBody with enough length to pass validation checks easily."}]}\n```',
    expectTarget: '🔑 Brute-Forcing Secrets'
  },
  {
    name: 'raw markdown fallback',
    text: '```markdown\n# 🔑 Brute-Forcing Secrets\n\n## Intro\nUse wordlists and filters for ffuf brute forcing in lab environments.\n```',
    expectTarget: '🔑 Brute-Forcing Secrets'
  },
  {
    name: 'gemma4 loose edit_note format',
    text: '```deus-actions\nedit_note: {target: "What is Ffuf?", book: "ffuf Master Guide", content: "## What is Ffuf?\\n\\nFfuf is a fast web fuzzer.\\n\\n### Features\\n* Speed\\n* Flexibility\\n"}\n```',
    expectTarget: 'What is Ffuf?'
  },
  {
    name: 'gemma4 malformed json with quotes in content',
    text: '```deus-actions\n{"actions":[{"type":"edit_note","target":"What is Ffuf?","book":"ffuf Master Guide","content":"# What is Ffuf?\\n\\nFfuf is called \\"fast\\" and great for "fuzzing" endpoints in lab environments with proper authorization only.\\n\\n## Summary\\nMore detail here to pass length checks easily."}]}\n```',
    expectTarget: 'What is Ffuf?'
  }
];

let failed = 0;
for (const s of samples) {
  const edit = parsePageContentFromAi(s.text, page, bookName);
  const target = edit?.target || edit?.title;
  const ok = !!edit?.content && (target === s.expectTarget || edit?.target === page.title);
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${s.name}`);
  if (!ok) {
    failed++;
    console.log('  got:', edit);
  }
}

async function checkOllama() {
  try {
    const res = await fetch('http://localhost:11434/api/tags');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const models = (data.models || []).map(m => m.name);
    console.log(`Ollama: OK (${models.length} models)`);
    if (models.length) console.log('  models:', models.slice(0, 5).join(', '));
  } catch (e) {
    console.log('Ollama: unavailable —', e.message);
  }
}

await checkOllama();
process.exit(failed ? 1 : 0);
