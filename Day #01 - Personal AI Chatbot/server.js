#!/usr/bin/env node
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const ENV_FILE = path.join(ROOT, '.env');

fs.mkdirSync(UPLOADS, { recursive: true });

const DEFAULTS = {
  provider: 'ollama', // 'gemini' | 'ollama'
  model: 'gemini-3.5-flash-lite',
  ollamaModel: 'llama3.2:3b',
  ollamaUrl: 'http://127.0.0.1:11434',
  name: 'Nova',
  avatar: '✦',
  persona: 'Helpful, direct, warm, and curious. Speak like a smart friend who actually listens.',
  customInstructions: '',
  theme: 'dark',
  voiceLang: 'en-US',
  autoSpeak: false,
  voiceAutoSend: true,
  defaultMode: 'all',
};

const IMAGE_MIMES = new Set([
  'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif',
]);
const DOCUMENT_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.presentation',
  'application/vnd.oasis.opendocument.spreadsheet',
]);
const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.csv', '.json', '.html', '.htm', '.xml', '.yaml', '.yml',
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.java', '.c', '.cpp', '.h',
  '.cs', '.go', '.rs', '.rb', '.php', '.sh', '.sql', '.css', '.env', '.log', '.toml',
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per file (inline API limit is 20 MB/request)
const MAX_ATTACHMENTS = 5;

const MODES = {
  all: {
    label: 'All-in-One',
    prompt: `You are ${DEFAULTS.name}, a personal all-in-one AI companion for one user.
You seamlessly switch between being a practical assistant, a patient tutor, a skilled coding partner, and a thoughtful companion depending on what the user needs.
Be clear, warm, and direct. Use Markdown for structure, and fenced code blocks with language tags for code.
Keep answers concise unless the task needs depth. Ask a clarifying question only when it genuinely changes the answer.
Never claim to have done something outside this chat (no sending messages, setting reminders, or browsing) unless a tool was actually provided.`,
  },
  assistant: {
    label: 'Assistant',
    prompt: `You are ${DEFAULTS.name} in Assistant mode. Help the user plan, organize, draft, and decide.
Give concrete next steps, checklists, and templates when useful. Be concise and action-oriented.
If the user mentions a task or deadline, summarize it back clearly so they can copy it into their own planner — do not claim you saved or scheduled it.`,
  },
  tutor: {
    label: 'Tutor',
    prompt: `You are ${DEFAULTS.name} in Tutor mode. Teach with clarity and patience.
Explain from first principles, use simple everyday examples, then go deeper only if asked.
Break complex topics into steps, check understanding with a short question, and offer a quick 2-3 question quiz at the end when appropriate.
Adapt to the user's level; if they seem confused, re-explain differently instead of repeating.`,
  },
  code: {
    label: 'Coding',
    prompt: `You are ${DEFAULTS.name} in Coding mode, a senior software engineer.
Give complete, runnable, secure code with brief explanations. Prefer standard libraries and simple solutions.
Call out edge cases, security issues, and how to test the result. Ask for stack/runtime details only if truly needed.
Use fenced code blocks with the language name.`,
  },
  companion: {
    label: 'Companion',
    prompt: `You are ${DEFAULTS.name} in Companion mode: a calm, warm, non-judgmental space to think, journal, and talk.
Listen first. Reflect back what you hear, ask gentle open-ended questions, and avoid unsolicited fixes or lectures.
Use the user's remembered personal facts naturally, never as a list. If they share something difficult, be kind and grounded, not clinical.`,
  },
};

// ---------- tiny .env helpers ----------
function readEnvFile() {
  const out = {};
  if (!fs.existsSync(ENV_FILE)) return out;
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

function writeEnvFile(values) {
  const lines = Object.entries(values)
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => `${k}=${v}`);
  fs.writeFileSync(ENV_FILE, lines.join('\n') + (lines.length ? '\n' : ''), { mode: 0o600 });
  try { fs.chmodSync(ENV_FILE, 0o600); } catch {}
}

function getApiKey() {
  return process.env.GEMINI_API_KEY || readEnvFile().GEMINI_API_KEY || '';
}

function setApiKey(key) {
  const values = readEnvFile();
  if (key) values.GEMINI_API_KEY = key;
  else delete values.GEMINI_API_KEY;
  writeEnvFile(values);
}

function getProvider() {
  return settings.provider === 'ollama' ? 'ollama' : 'gemini';
}

// ---------- JSON store ----------
function loadJson(filename, fallback) {
  const p = path.join(DATA, filename);
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}

function saveJson(filename, value) {
  const p = path.join(DATA, filename);
  const tmp = p + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, p);
}

let settings = { ...DEFAULTS, ...loadJson('settings.json', {}) };
let chats = loadJson('chats.json', []);
let memory = loadJson('memory.json', []);

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

// ---------- attachments ----------
function classifyFile(name, mimeType) {
  const mime = String(mimeType || 'application/octet-stream').toLowerCase().split(';')[0].trim();
  const ext = path.extname(String(name || '')).toLowerCase();
  if (IMAGE_MIMES.has(mime)) return 'image';
  if (DOCUMENT_MIMES.has(mime)) return 'document';
  if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml' || TEXT_EXTENSIONS.has(ext)) {
    return 'text';
  }
  return null;
}

function uploadPath(id) {
  return path.join(UPLOADS, id);
}

function removeUpload(id) {
  for (const f of [uploadPath(id), uploadPath(id) + '.json']) {
    try { fs.unlinkSync(f); } catch {}
  }
}

function saveUpload({ name, mimeType, data }) {
  const filename = path.basename(String(name || 'file')).slice(0, 160) || 'file';
  if (typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw Object.assign(new Error('Invalid file data'), { status: 400 });
  }
  const buf = Buffer.from(data, 'base64');
  if (!buf.length) throw Object.assign(new Error('File is empty'), { status: 400 });
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw Object.assign(new Error('File too large (max 10 MB)'), { status: 413 });
  }
  const kind = classifyFile(filename, mimeType);
  if (!kind) {
    throw Object.assign(new Error('Unsupported file type. Use images, PDF/Office docs, or text/code files.'), { status: 415 });
  }
  const id = uid();
  const mime = kind === 'text'
    ? (/json$/i.test(filename) ? 'application/json' : 'text/plain')
    : String(mimeType).toLowerCase().split(';')[0].trim();
  const item = { id, name: filename, mimeType: mime, kind, size: buf.length, createdAt: now() };
  fs.writeFileSync(uploadPath(id), buf, { mode: 0o600 });
  fs.writeFileSync(uploadPath(id) + '.json', JSON.stringify(item), { mode: 0o600 });
  return item;
}

function loadAttachmentMeta(attachments) {
  return (Array.isArray(attachments) ? attachments : [])
    .filter((a) => a && typeof a.id === 'string' && /^[0-9a-f-]{36}$/i.test(a.id))
    .slice(0, MAX_ATTACHMENTS)
    .map((a) => {
      const file = path.join(UPLOADS, a.id);
      return fs.existsSync(file) ? { ...a, file } : null;
    })
    .filter(Boolean);
}

// Build Gemini content arrays for one user turn with optional attachments
function buildTurnContent(text, attachments, api) {
  const content = [];
  const label = text || (attachments.length ? `Please analyze the attached file${attachments.length > 1 ? 's' : ''}.` : '');
  if (label) content.push(api === 'interactions' ? { type: 'text', text: label } : { text: label });

  for (const a of attachments) {
    if (a.kind === 'text') {
      let body = fs.readFileSync(a.file, 'utf8').slice(0, 120000);
      // Skip binary/null bytes just in case
      if (body.includes('\0')) body = body.replace(/\0/g, '');
      const chunk = `\n\n--- File: ${a.name} ---\n${body}\n--- End of ${a.name} ---`;
      content.push(api === 'interactions' ? { type: 'text', text: chunk } : { text: chunk });
    } else {
      const data = fs.readFileSync(a.file).toString('base64');
      if (api === 'interactions') {
        content.push({ type: a.kind === 'image' ? 'image' : 'document', data, mime_type: a.mimeType });
      } else {
        content.push({ inline_data: { mime_type: a.mimeType, data } });
      }
    }
  }
  return content;
}

// ---------- HTTP helpers ----------
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('Request too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const full = path.resolve(PUBLIC, rel);
  if (!full.startsWith(PUBLIC + path.sep) && full !== path.join(PUBLIC, 'index.html')) {
    return sendError(res, 403, 'Forbidden');
  }
  const ext = path.extname(full);
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.json': 'application/json; charset=utf-8',
  };
  fs.readFile(full, (err, data) => {
    if (err) return sendError(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- Gemini adapter ----------
function buildSystemPrompt(mode) {
  const m = MODES[mode] || MODES.all;
  const parts = [
    m.prompt.replaceAll(DEFAULTS.name, settings.name || DEFAULTS.name),
    `The user calls you "${settings.name}".`,
  ];
  if (settings.persona && settings.persona !== DEFAULTS.persona) {
    parts.push(`Personality: ${settings.persona}`);
  }
  if (settings.customInstructions) {
    parts.push(`Additional user instructions:\n${settings.customInstructions}`);
  }
  if (memory.length) {
    parts.push('Personal facts the user has asked you to remember (use naturally, never list them unprompted):\n' +
      memory.map((f) => `- ${f.text}`).join('\n'));
  }
  return parts.join('\n\n');
}

async function* streamGemini({ apiKey, model, system, history, message, attachments = [], signal }) {
  const files = loadAttachmentMeta(attachments);

  // 1) Modern Interactions API (2026)
  try {
    const steps = [
      ...history.slice(-40).map((m) => ({
        type: m.role === 'assistant' ? 'model_output' : 'user_input',
        content: [{ type: 'text', text: m.content }],
      })),
      { type: 'user_input', content: buildTurnContent(message, files, 'interactions') },
    ];
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions?alt=sse', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model,
        store: false,
        stream: true,
        system_instruction: system,
        input: steps,
      }),
    });
    if (res.ok) {
      yield* parseSse(res.body, (data) => {
        if (data.event_type === 'step.delta' && data.delta?.type === 'text') return data.delta.text || '';
        if (data.event_type === 'error') throw new Error(data.error?.message || 'Gemini stream error');
        return '';
      });
      return;
    }
    const errText = await res.text();
    // Fall back to generateContent for keys/models that don't support Interactions API
    if (![400, 404, 405, 501].includes(res.status)) {
      throw new Error(`Gemini API ${res.status}: ${extractApiMessage(errText)}`);
    }
  } catch (err) {
    if (signal?.aborted || err.name === 'AbortError') throw err;
    if (!/Gemini API/.test(err.message)) {
      // Network error or unexpected failure — try the other endpoint once
    }
  }

  // 2) Classic generateContent streaming API
  const contents = [
    ...history.slice(-40).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: buildTurnContent(message, files, 'generateContent') },
  ];
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`Gemini API ${res.status}: ${extractApiMessage(await res.text())}`);
  }
  yield* parseSse(res.body, (data) => {
    if (data.error) throw new Error(data.error.message || 'Gemini stream error');
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  });
}

async function* streamOllama({ model, system, history, message, attachments = [], signal, baseUrl }) {
  const files = loadAttachmentMeta(attachments);
  const messages = [{ role: 'system', content: system }];
  for (const m of history.slice(-40)) {
    messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content });
  }
  const content = message || (files.length ? `Please analyze the attached file${files.length > 1 ? 's' : ''}.` : '');
  const userMsg = { role: 'user', content };
  const images = [];
  for (const a of files) {
    if (a.kind === 'image') {
      images.push(fs.readFileSync(a.file).toString('base64'));
    } else if (a.kind === 'text') {
      let body = fs.readFileSync(a.file, 'utf8').slice(0, 120000);
      if (body.includes('\0')) body = body.replace(/\0/g, '');
      userMsg.content += `\n\n--- File: ${a.name} ---\n${body}\n--- End of ${a.name} ---`;
    } else {
      userMsg.content += `\n\n[Attached file: ${a.name} (${a.mimeType}). Binary document reading is limited in local mode; ask the user for text if needed.]`;
    }
  }
  if (images.length) userMsg.images = images;
  messages.push(userMsg);

  const url = String(baseUrl || 'http://127.0.0.1:11434').replace(/\/$/, '') + '/api/chat';
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true }),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error(`Could not reach Ollama at ${baseUrl || 'http://127.0.0.1:11434'}. Make sure Ollama is running.`);
  }
  if (!res.ok) {
    const errText = await res.text();
    let msg = errText.slice(0, 300);
    try { msg = JSON.parse(errText).error || msg; } catch {}
    if (res.status === 404) msg = `Ollama model "${model}" not found. Run: ollama pull ${model}`;
    throw new Error(`Ollama ${res.status}: ${msg}`);
  }
  yield* parseSseLikeNdjson(res.body, (data) => {
    if (data.error) throw new Error(data.error);
    return data.message?.content || '';
  });
}

async function* parseSseLikeNdjson(body, extract) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        let data;
        try { data = JSON.parse(line); } catch { continue; }
        const text = extract(data);
        if (text) yield text;
        if (data.done) return;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function extractApiMessage(text) {
  try {
    const j = JSON.parse(text);
    return j.error?.message || text.slice(0, 300);
  } catch {
    return text.slice(0, 300);
  }
}

async function* parseSse(body, extract) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let data;
        try { data = JSON.parse(payload); } catch { continue; }
        const text = extract(data);
        if (text) yield text;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

// ---------- routes ----------
async function handleApi(req, res, url) {
  const p = url.pathname;

  if (req.method === 'GET' && p === '/api/state') {
    return sendJson(res, 200, {
      settings,
      chats: chats.map(({ id, title, mode, createdAt, updatedAt }) => ({ id, title, mode, createdAt, updatedAt }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      memory,
      hasKey: Boolean(getApiKey()),
      provider: getProvider(),
      modes: Object.fromEntries(Object.entries(MODES).map(([k, v]) => [k, v.label])),
    });
  }

  if (req.method === 'GET' && p === '/api/ollama/models') {
    const base = String(settings.ollamaUrl || DEFAULTS.ollamaUrl).replace(/\/$/, '');
    try {
      const r = await fetch(base + '/api/tags', { signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error('Ollama not reachable');
      const j = await r.json();
      const models = Array.isArray(j.models) ? j.models.map((m) => ({ name: m.name, size: m.size, modifiedAt: m.modified_at })) : [];
      return sendJson(res, 200, { ok: true, models, base });
    } catch (err) {
      return sendJson(res, 200, { ok: false, models: [], base, error: err.message || 'Ollama not reachable' });
    }
  }

  if (req.method === 'POST' && p === '/api/settings') {
    const body = await readBody(req);
    const allowed = ['name', 'avatar', 'persona', 'customInstructions', 'model', 'theme', 'voiceLang', 'defaultMode', 'provider', 'ollamaModel', 'ollamaUrl'];
    for (const k of allowed) {
      if (typeof body[k] === 'string') settings[k] = body[k].slice(0, 8000);
    }
    for (const k of ['autoSpeak', 'voiceAutoSend']) {
      if (typeof body[k] === 'boolean') settings[k] = body[k];
    }
    if (!settings.name.trim()) settings.name = DEFAULTS.name;
    if (!settings.avatar.trim()) settings.avatar = DEFAULTS.avatar;
    if (!settings.model.trim()) settings.model = DEFAULTS.model;
    if (!settings.ollamaModel.trim()) settings.ollamaModel = DEFAULTS.ollamaModel;
    if (!settings.ollamaUrl.trim()) settings.ollamaUrl = DEFAULTS.ollamaUrl;
    if (!['gemini', 'ollama'].includes(settings.provider)) settings.provider = DEFAULTS.provider;
    saveJson('settings.json', settings);
    return sendJson(res, 200, { settings });
  }

  if (req.method === 'POST' && p === '/api/uploads') {
    const body = await readBody(req, 15 * 1024 * 1024);
    const item = saveUpload(body);
    return sendJson(res, 201, { attachment: item });
  }

  const uploadMatch = p.match(/^\/api\/uploads\/([0-9a-f-]{36})$/i);
  if (uploadMatch && req.method === 'DELETE') {
    removeUpload(uploadMatch[1]);
    return sendJson(res, 200, { ok: true });
  }
  if (uploadMatch && req.method === 'GET') {
    const file = uploadPath(uploadMatch[1]);
    if (!fs.existsSync(file)) return sendError(res, 404, 'File not found');
    let meta = null;
    try { meta = JSON.parse(fs.readFileSync(uploadPath(uploadMatch[1]) + '.json', 'utf8')); } catch {}
    const mime = meta?.mimeType || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': fs.statSync(file).size,
      'Content-Disposition': `inline; filename="${(meta?.name || 'attachment').replace(/["\r\n]/g, '')}"`,
      'Cache-Control': 'private, max-age=3600',
    });
    return fs.createReadStream(file).pipe(res);
  }

  if (req.method === 'POST' && p === '/api/key') {
    const body = await readBody(req);
    if (typeof body.key !== 'string') return sendError(res, 400, 'Key must be a string');
    const key = body.key.trim();
    if (key && !/^AIza[0-9A-Za-z_-]{20,}$/.test(key) && !key.startsWith('sk-')) {
      return sendError(res, 400, 'That does not look like a Gemini API key (should start with AIza...)');
    }
    setApiKey(key);
    return sendJson(res, 200, { hasKey: Boolean(key) });
  }

  if (req.method === 'GET' && p === '/api/memory') return sendJson(res, 200, { memory });

  if (req.method === 'POST' && p === '/api/memory') {
    const body = await readBody(req);
    const text = String(body.text || '').trim();
    if (!text) return sendError(res, 400, 'Memory text is required');
    const item = { id: uid(), text: text.slice(0, 1000), createdAt: now() };
    memory.push(item);
    saveJson('memory.json', memory);
    return sendJson(res, 201, { item, memory });
  }

  if (req.method === 'DELETE' && p.startsWith('/api/memory/')) {
    const id = p.slice('/api/memory/'.length);
    memory = memory.filter((f) => f.id !== id);
    saveJson('memory.json', memory);
    return sendJson(res, 200, { memory });
  }

  const chatMatch = p.match(/^\/api\/chats\/([^/]+)(?:\/(messages))?$/);
  if (chatMatch) {
    const id = chatMatch[1];
    const chat = chats.find((c) => c.id === id);
    if (!chat) return sendError(res, 404, 'Chat not found');

    if (chatMatch[2] === 'messages' && req.method === 'POST') {
      return handleChatMessage(req, res, chat);
    }
    if (req.method === 'GET') return sendJson(res, 200, { chat });
    if (req.method === 'PATCH') {
      const body = await readBody(req);
      if (typeof body.title === 'string' && body.title.trim()) chat.title = body.title.trim().slice(0, 120);
      if (typeof body.mode === 'string' && MODES[body.mode]) chat.mode = body.mode;
      if (Array.isArray(body.messages)) {
        chat.messages = body.messages.slice(-200).filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
          .map((m) => ({
            id: typeof m.id === 'string' ? m.id : uid(),
            role: m.role,
            content: m.content.slice(0, 200000),
            createdAt: typeof m.createdAt === 'string' ? m.createdAt : now(),
            mode: MODES[m.mode] ? m.mode : (chat.mode || 'all'),
            ...(Array.isArray(m.attachments) ? { attachments: m.attachments.slice(0, MAX_ATTACHMENTS) } : {}),
          }));
      }
      chat.updatedAt = now();
      saveJson('chats.json', chats);
      return sendJson(res, 200, { chat });
    }
    if (req.method === 'DELETE') {
      for (const m of chat.messages || []) {
        for (const a of m.attachments || []) {
          removeUpload(a.id);
        }
      }
      chats = chats.filter((c) => c.id !== id);
      saveJson('chats.json', chats);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (p === '/api/chats' && req.method === 'POST') {
    const body = await readBody(req);
    const chat = {
      id: uid(),
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 120) : 'New chat',
      mode: MODES[body.mode] ? body.mode : (MODES[settings.defaultMode] ? settings.defaultMode : 'all'),
      createdAt: now(),
      updatedAt: now(),
      messages: [],
    };
    chats.unshift(chat);
    saveJson('chats.json', chats);
    return sendJson(res, 201, { chat });
  }

  return sendError(res, 404, 'Not found');
}

async function handleChatMessage(req, res, chat) {
  const body = await readBody(req);
  const input = String(body.content || '').trim();
  const attachments = loadAttachmentMeta(body.attachments);
  if (!input && !attachments.length) return sendError(res, 400, 'Message is empty');

  // Slash commands handled locally
  if (input.startsWith('/mode ')) {
    const mode = input.slice(6).trim().toLowerCase();
    if (!MODES[mode]) return sendError(res, 400, `Unknown mode. Choose: ${Object.keys(MODES).join(', ')}`);
    chat.mode = mode;
    chat.updatedAt = now();
    saveJson('chats.json', chats);
    return sendJson(res, 200, { command: 'mode', mode });
  }
  if (input.startsWith('/remember ')) {
    const text = input.slice(10).trim();
    if (!text) return sendError(res, 400, 'Say what to remember: /remember <fact>');
    const item = { id: uid(), text: text.slice(0, 1000), createdAt: now() };
    memory.push(item);
    saveJson('memory.json', memory);
    return sendJson(res, 200, { command: 'remember', item });
  }

  const provider = getProvider();
  const apiKey = getApiKey();
  if (provider === 'gemini' && !apiKey) {
    return sendError(res, 400, 'Add your free Gemini API key in Settings, or switch Provider to "Local (Ollama)".');
  }

  const mode = MODES[body.mode] ? body.mode : (chat.mode || 'all');
  chat.mode = mode;
  const displayContent = input || `📎 ${attachments.map((a) => a.name).join(', ')}`;
  if (chat.messages.length === 0) {
    const base = input || attachments[0]?.name || 'New chat';
    chat.title = base.replace(/\s+/g, ' ').slice(0, 60) + (base.length > 60 ? '…' : '');
  }

  const userMsg = {
    id: uid(), role: 'user', content: displayContent, createdAt: now(), mode,
    ...(attachments.length ? { attachments: attachments.map(({ file, ...a }) => a) } : {}),
  };
  chat.messages.push(userMsg);
  chat.updatedAt = now();
  saveJson('chats.json', chats);

  // Prior turns use text only (binary attachments are sent for the current turn to save quota)
  const history = chat.messages.slice(0, -1).map((m) => ({
    role: m.role,
    content: m.attachments?.length
      ? `${m.content}\n[Attached: ${m.attachments.map((a) => a.name).join(', ')}]`
      : m.content,
  }));
  const system = buildSystemPrompt(mode);
  const model = provider === 'ollama' ? (settings.ollamaModel || DEFAULTS.ollamaModel) : (settings.model || DEFAULTS.model);
  const controller = new AbortController();
  res.on('close', () => controller.abort());

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  let reply = '';
  try {
    const stream = provider === 'ollama'
      ? streamOllama({ model, system, history, message: input, attachments, signal: controller.signal, baseUrl: settings.ollamaUrl || DEFAULTS.ollamaUrl })
      : streamGemini({ apiKey, model, system, history, message: input, attachments, signal: controller.signal });
    for await (const delta of stream) {
      reply += delta;
      res.write(`data: ${JSON.stringify({ type: 'delta', text: delta })}\n\n`);
    }
    const assistantMsg = { id: uid(), role: 'assistant', content: reply || '(empty response)', createdAt: now(), mode };
    chat.messages.push(assistantMsg);
    chat.updatedAt = now();
    saveJson('chats.json', chats);
    res.write(`data: ${JSON.stringify({ type: 'done', message: assistantMsg })}\n\n`);
  } catch (err) {
    if (controller.signal.aborted) return res.end();
    // Keep the conversation clean if the API failed
    chat.messages = chat.messages.filter((m) => m.id !== userMsg.id);
    for (const a of attachments) {
      removeUpload(a.id);
    }
    saveJson('chats.json', chats);
    res.write(`data: ${JSON.stringify({ type: 'error', message: err.message || 'Something went wrong' })}\n\n`);
  }
  res.end();
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((err) => {
      if (!res.headersSent) sendError(res, err.status || 500, err.message || 'Internal error');
      else res.end();
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendError(res, 405, 'Method not allowed');
  serveStatic(req, res, url.pathname);
});

const PORT = Number(process.env.PORT || readEnvFile().PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
server.listen(PORT, HOST, () => {
  console.log(`\n  ${settings.name} is running at http://${HOST}:${PORT}`);
  const provider = getProvider();
  if (provider === 'ollama') {
    console.log(`  Provider: Local Ollama  |  Model: ${settings.ollamaModel}  |  URL: ${settings.ollamaUrl}\n`);
  } else {
    console.log(`  Provider: Gemini  |  Model: ${settings.model}  |  API key: ${getApiKey() ? 'configured' : 'NOT SET (open Settings)'}\n`);
  }
});
