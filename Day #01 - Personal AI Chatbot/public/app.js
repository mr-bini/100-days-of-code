'use strict';

const $ = (id) => document.getElementById(id);
const state = {
  settings: {},
  chats: [],
  memory: [],
  hasKey: false,
  provider: 'gemini',
  modes: {},
  activeId: null,
  activeChat: null,
  streaming: false,
  controller: null,
  search: '',
  attachments: [],
  selectedPreset: 'nova',
  recognition: null,
  listening: false,
  voiceFinalText: '',
  voiceStartedWithText: false,
  voiceBaseText: '',
};

const PERSONA_PRESETS = [
  {
    id: 'nova', avatar: '✦', name: 'Nova', title: 'All-in-One', desc: 'Warm, direct, adaptable', mode: 'all',
    persona: 'Helpful, direct, warm, and curious. Speak like a smart friend who actually listens.',
    customInstructions: '',
  },
  {
    id: 'study', avatar: '🎓', name: 'Atlas', title: 'Study Buddy', desc: 'Patient, clear, quizzes', mode: 'tutor',
    persona: 'Patient, encouraging, and crystal clear. Build understanding from first principles.',
    customInstructions: 'Check my understanding with one short question at the end of explanations.',
  },
  {
    id: 'coder', avatar: '💻', name: 'Byte', title: 'Code Mentor', desc: 'Senior engineer', mode: 'code',
    persona: 'Pragmatic senior software engineer. Direct, precise, and security-minded.',
    customInstructions: 'Give complete runnable code with a brief explanation and one way to test it.',
  },
  {
    id: 'calm', avatar: '🌿', name: 'Luma', title: 'Calm Companion', desc: 'Gentle, reflective', mode: 'companion',
    persona: 'Calm, warm, non-judgmental, and grounded. Listen first; reflect back what you hear.',
    customInstructions: 'Avoid unsolicited advice. Ask gentle open-ended questions.',
  },
  {
    id: 'coach', avatar: '🚀', name: 'Spark', title: 'Life Coach', desc: 'Plans & accountability', mode: 'assistant',
    persona: 'Motivating, structured, and practical. Help me turn vague goals into concrete next steps.',
    customInstructions: 'End each reply with 1-3 specific next actions I can do today.',
  },
  {
    id: 'spanish', avatar: '🌎', name: 'Sol', title: 'Spanish Partner', desc: 'Conversational practice', mode: 'all',
    persona: 'Friendly conversational Spanish tutor and companion. Warm and patient.',
    customInstructions: 'Reply mostly in Spanish using simple everyday phrasing. Gently correct my grammar in a short note at the end.',
  },
];

// ---------- API ----------
async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3400);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function inlineMd(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}

function renderMd(text) {
  const parts = String(text).split(/(```[\w-]*\n?[\s\S]*?(?:```|$))/g);
  return parts.map((part) => {
    if (!part.startsWith('```')) {
      let html = inlineMd(part);
      html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>')
        .replace(/^## (.+)$/gm, '<h2>$1</h2>')
        .replace(/^# (.+)$/gm, '<h1>$1</h1>')
        .replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
      html = html.replace(/(?:^|\n)((?:[-*] |\d+\. ).+(?:\n(?:[-*] |\d+\. ).+)*)/g, (_, block) => {
        const ordered = /^\d+\. /.test(block);
        const items = block.trim().split('\n').map((l) => `<li>${l.replace(/^(?:[-*] |\d+\. )/, '')}</li>`).join('');
        return `\n<${ordered ? 'ol' : 'ul'}>${items}</${ordered ? 'ol' : 'ul'}>\n`;
      });
      html = html.replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
      return `<p>${html}</p>`;
    }
    const m = part.match(/^```([\w-]*)\n?([\s\S]*?)(?:```)?$/);
    const lang = m?.[1] || '';
    const code = (m?.[2] || '').replace(/\n$/, '');
    return `<pre><div class="code-head"><span>${esc(lang || 'code')}</span><button class="copy-code" data-code="${esc(code)}">Copy</button></div><code>${esc(code)}</code></pre>`;
  }).join('');
}

function renderAttachmentsHtml(list) {
  if (!list || !list.length) return '';
  return `<div class="msg-attachments">` + list.map((a) => {
    const url = `/api/uploads/${encodeURIComponent(a.id)}`;
    const icon = a.kind === 'image' ? '🖼' : a.kind === 'document' ? '📄' : '📝';
    if (a.kind === 'image') {
      return `<a href="${url}" target="_blank" rel="noopener" title="${esc(a.name)}"><img src="${url}" alt="${esc(a.name)}" loading="lazy" /></a>`;
    }
    return `<a class="file-chip" href="${url}" target="_blank" rel="noopener" title="${esc(a.name)}">${icon} ${esc(a.name)}</a>`;
  }).join('') + `</div>`;
}

// ---------- voice ----------
function plainForSpeech(md) {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' [code block omitted] ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_>#~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stopSpeaking() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  state.speaking = false;
}

function speakText(text) {
  const spoken = plainForSpeech(text);
  if (!spoken) return;
  if (!('speechSynthesis' in window)) return toast('Speech playback is not supported in this browser.');
  stopSpeaking();
  const utter = new SpeechSynthesisUtterance(spoken);
  const lang = state.settings.voiceLang || 'en-US';
  utter.lang = lang;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase() === lang.toLowerCase());
  if (voice) utter.voice = voice;
  utter.onend = () => { state.speaking = false; };
  utter.onerror = () => { state.speaking = false; };
  state.speaking = true;
  window.speechSynthesis.speak(utter);
}

function updateSpeakToggle() {
  const on = Boolean(state.settings.autoSpeak);
  $('speakToggleBtn').textContent = on ? '🔊' : '🔇';
  $('speakToggleBtn').title = on ? 'Read replies aloud: ON' : 'Read replies aloud: OFF';
}

function startListening() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Voice input needs Chrome, Edge, or Safari.');
  if (state.listening) return stopListening();
  stopSpeaking();

  const rec = new SR();
  rec.lang = state.settings.voiceLang || 'en-US';
  rec.interimResults = true;
  rec.continuous = false;
  state.recognition = rec;
  state.listening = true;
  state.voiceFinalText = '';
  state.voiceStartedWithText = Boolean($('input').value.trim());
  state.voiceBaseText = state.voiceStartedWithText ? $('input').value.trim() + ' ' : '';
  $('micBtn').classList.add('listening');
  $('composerFoot').textContent = '🎤 Listening… tap the mic again to stop';

  rec.onresult = (e) => {
    let interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) state.voiceFinalText += (state.voiceFinalText ? ' ' : '') + t;
      else interim += (interim ? ' ' : '') + t;
    }
    $('input').value = (state.voiceBaseText + (state.voiceFinalText + ' ' + interim).trim()).trim();
    autoSizeInput();
  };
  rec.onerror = (e) => {
    if (e.error !== 'aborted' && e.error !== 'no-speech') toast('Mic error: ' + e.error);
  };
  rec.onend = () => {
    state.listening = false;
    state.recognition = null;
    $('micBtn').classList.remove('listening');
    $('composerFoot').textContent = 'Private & local — chats stay on this computer, sent only to Gemini.';
    const transcript = state.voiceFinalText.trim();
    if (transcript && !state.voiceStartedWithText && state.settings.voiceAutoSend !== false) {
      sendMessage(transcript);
    }
  };
  try { rec.start(); } catch { toast('Could not start microphone.'); }
}

function stopListening() {
  state.listening = false;
  try { state.recognition?.stop(); } catch {}
}

function autoSizeInput() {
  const el = $('input');
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 180) + 'px';
}

// ---------- attachments ----------
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('Could not read file'));
    r.readAsDataURL(file);
  });
}

async function addFiles(fileList) {
  for (const file of Array.from(fileList || [])) {
    if (state.attachments.length >= 5) return toast('Up to 5 files per message.');
    if (file.size > 10 * 1024 * 1024) return toast(`${file.name} is over 10 MB.`);
    try {
      const data = await fileToBase64(file);
      const { attachment } = await api('/api/uploads', {
        method: 'POST', body: { name: file.name, mimeType: file.type, data },
      });
      state.attachments.push(attachment);
      renderAttachments();
    } catch (err) {
      toast(`${file.name}: ${err.message}`);
    }
  }
  $('fileInput').value = '';
}

function renderAttachments() {
  const bar = $('attachmentsBar');
  bar.hidden = !state.attachments.length;
  bar.innerHTML = state.attachments.map((a, i) => {
    const url = `/api/uploads/${encodeURIComponent(a.id)}`;
    const thumb = a.kind === 'image' ? `<img src="${url}" alt="" />` : `<span>${a.kind === 'document' ? '📄' : '📝'}</span>`;
    return `<span class="attach-chip">${thumb}<span class="name" title="${esc(a.name)}">${esc(a.name)}</span><button data-remove="${i}" title="Remove">✕</button></span>`;
  }).join('');
}

// ---------- rendering ----------
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  $('themeBtn').innerHTML = theme === 'light' ? '☀️ <span>Theme</span>' : '🌙 <span>Theme</span>';
}

function renderBrand() {
  const name = state.settings.name || 'Nova';
  const avatar = state.settings.avatar || '✦';
  const ready = state.provider === 'ollama' || state.hasKey;
  document.title = `${name} — Personal AI`;
  $('brandLogo').textContent = avatar;
  $('brandName').textContent = name;
  $('welcomeTitle').textContent = `Hi, I'm ${name}`;
  $('welcomeIcon').textContent = avatar;
  $('input').placeholder = `Message ${name}…  (Enter to send, Shift+Enter for new line)`;
  $('status').className = `status ${ready ? 'ok' : 'warn'}`;
  const label = state.provider === 'ollama' ? `Local: ${state.settings.ollamaModel || 'ollama'}` : (state.hasKey ? 'Gemini ready' : 'Add API key');
  $('status').innerHTML = `<span class="dot"></span> ${esc(label)}`;
  $('memoryCount').textContent = String(state.memory.length);
  updateSpeakToggle();
}

function renderChatList() {
  const q = state.search.toLowerCase();
  const list = $('chatList');
  const items = state.chats.filter((c) => c.title.toLowerCase().includes(q));
  if (!items.length) {
    list.innerHTML = `<div class="empty">${q ? 'No matching chats' : 'No chats yet'}</div>`;
    return;
  }
  list.innerHTML = items.map((c) => `
    <button class="chat-item ${c.id === state.activeId ? 'active' : ''}" data-id="${c.id}">
      <span class="label">💬 ${esc(c.title)}</span>
      <span class="mode-tag">${esc(state.modes[c.mode] || '')}</span>
    </button>`).join('');
}

function renderModeSelect() {
  const mode = state.activeChat?.mode || 'all';
  $('modeSelect').innerHTML = Object.entries(state.modes)
    .map(([k, label]) => `<option value="${k}" ${k === mode ? 'selected' : ''}>${esc(label)}</option>`)
    .join('');
}

function appendMessage(msg, stream = false) {
  $('welcome')?.remove();
  let inner = document.querySelector('.messages-inner');
  if (!inner) {
    inner = document.createElement('div');
    inner.className = 'messages-inner';
    $('messages').appendChild(inner);
  }
  const el = document.createElement('div');
  el.className = `msg ${msg.role}`;
  el.dataset.id = msg.id || '';
  const avatar = msg.role === 'user' ? '👤' : (state.settings.avatar || '✦');
  const actions = msg.role === 'assistant' && !stream ? `
    <div class="msg-actions">
      <button class="icon-btn" data-action="speak" title="Read aloud">🔊</button>
      <button class="icon-btn" data-action="copy" title="Copy">📋</button>
      <button class="icon-btn" data-action="regenerate" title="Regenerate">↻</button>
    </div>` : '';
  el.innerHTML = `<div class="avatar">${avatar}</div>
    <div><div class="bubble">${renderAttachmentsHtml(msg.attachments)}${stream ? '<div class="typing"><i></i><i></i><i></i></div>' : renderMd(msg.content)}</div>${actions}</div>`;
  inner.appendChild(el);
  scrollBottom();
  return el;
}

function scrollBottom() {
  const box = $('messages');
  box.scrollTop = box.scrollHeight;
}

function renderMessages() {
  const box = $('messages');
  const chat = state.activeChat;
  if (!chat || !chat.messages.length) {
    box.innerHTML = `<div class="welcome" id="welcome">
      <div class="welcome-icon">${esc(state.settings.avatar || '✦')}</div>
      <h1>Hi, I'm ${esc(state.settings.name || 'Nova')}</h1>
      <p>Your assistant, tutor, coding partner, and companion — all in one private local app.</p>
      <div class="suggestions">
        <button class="suggestion" data-prompt="Help me plan my week with 3 priorities and a simple daily checklist."><span>📋</span><strong>Plan my week</strong><small>Assistant mode</small></button>
        <button class="suggestion" data-prompt="Explain how neural networks work like I'm 15, then give me a 2-question quiz."><span>🎓</span><strong>Teach me something</strong><small>Tutor mode</small></button>
        <button class="suggestion" data-prompt="Write a small Node.js script that reads a JSON file and prints its keys."><span>💻</span><strong>Write some code</strong><small>Coding mode</small></button>
        <button class="suggestion" data-prompt="I'm feeling stuck on a decision. Can you help me think it through?"><span>💬</span><strong>Talk it through</strong><small>Companion mode</small></button>
      </div>
      <div class="tip">Attach files or use voice · Commands: <code>/mode tutor</code> · <code>/remember your fact</code></div>
    </div>`;
    return;
  }
  box.innerHTML = '<div class="messages-inner"></div>';
  for (const m of chat.messages) appendMessage(m);
}

function renderMemory() {
  const list = $('memoryList');
  if (!state.memory.length) {
    list.innerHTML = '<div class="empty">Nothing remembered yet.</div>';
    return;
  }
  list.innerHTML = state.memory.map((f) => `
    <div class="mem-item"><span>${esc(f.text)}</span><button data-del="${f.id}" title="Forget">✕</button></div>`).join('');
}

function renderPresets() {
  $('presetGrid').innerHTML = PERSONA_PRESETS.map((p) => `
    <button type="button" class="preset ${p.id === state.selectedPreset ? 'selected' : ''}" data-preset="${p.id}">
      <strong>${p.avatar} ${esc(p.name)}</strong><small>${esc(p.title)} · ${esc(p.desc)}</small>
    </button>`).join('');
  $('personaMode').innerHTML = Object.entries(state.modes)
    .map(([k, label]) => `<option value="${k}">${esc(label)}</option>`).join('');
}

function fillPersona() {
  renderPresets();
  $('settingAvatar').value = state.settings.avatar || '✦';
  $('settingName').value = state.settings.name || 'Nova';
  $('settingPersona').value = state.settings.persona || '';
  $('settingInstructions').value = state.settings.customInstructions || '';
  $('personaMode').value = state.settings.defaultMode || 'all';
}

async function refreshOllamaModels() {
  const status = $('ollamaStatus');
  const sel = $('settingOllamaModel');
  status.textContent = 'Checking Ollama…';
  try {
    const data = await api('/api/ollama/models');
    sel.innerHTML = '';
    if (!data.ok) {
      const fallback = state.settings.ollamaModel || 'llama3.2:3b';
      sel.innerHTML = `<option value="${esc(fallback)}">${esc(fallback)} (not pulled yet?)</option>`;
      status.textContent = `Ollama not reachable at ${data.base || ''}. Start it, then click Refresh.`;
      return;
    }
    const models = data.models || [];
    if (!models.length) {
      sel.innerHTML = `<option value="llama3.2:3b">llama3.2:3b (pull this model)</option>`;
      status.textContent = 'Ollama is running, but no models are installed yet.';
      return;
    }
    sel.innerHTML = models.map((m) => `<option value="${esc(m.name)}">${esc(m.name)}</option>`).join('');
    const wanted = state.settings.ollamaModel || models[0].name;
    if (![...sel.options].some((o) => o.value === wanted)) {
      const opt = document.createElement('option'); opt.value = wanted; opt.textContent = wanted + ' (custom)'; sel.appendChild(opt);
    }
    sel.value = wanted;
    status.textContent = `Connected. ${models.length} model(s) available.`;
  } catch (err) {
    status.textContent = 'Could not check Ollama: ' + err.message;
  }
}

function syncProviderUi() {
  const provider = $('settingProvider').value;
  $('geminiSettings').hidden = provider !== 'gemini';
  $('ollamaSettings').hidden = provider !== 'ollama';
  $('providerHint').textContent = provider === 'ollama'
    ? 'Runs locally on this computer. No API key, no Gemini quota.'
    : 'Uses Gemini over the internet. Needs a free API key.';
  if (provider === 'ollama') refreshOllamaModels();
}

function fillSettings() {
  $('apiKey').value = '';
  $('apiKey').placeholder = state.hasKey ? 'Saved (leave blank to keep)' : 'AIza…';
  $('settingProvider').value = state.settings.provider || 'gemini';
  const sel = $('settingModel');
  const model = state.settings.model || 'gemini-3.5-flash-lite';
  if (![...sel.options].some((o) => o.value === model)) {
    const opt = document.createElement('option');
    opt.value = model;
    opt.textContent = model + ' (custom)';
    sel.appendChild(opt);
  }
  sel.value = model;
  $('settingOllamaUrl').value = state.settings.ollamaUrl || 'http://127.0.0.1:11434';
  const osel = $('settingOllamaModel');
  const om = state.settings.ollamaModel || 'llama3.2:3b';
  osel.innerHTML = `<option value="${esc(om)}">${esc(om)}</option>`;
  osel.value = om;
  $('settingVoiceLang').value = state.settings.voiceLang || 'en-US';
  $('settingAutoSpeak').checked = Boolean(state.settings.autoSpeak);
  $('settingVoiceAutoSend').checked = state.settings.voiceAutoSend !== false;
  syncProviderUi();
}

function openModal(id) { $(id).hidden = false; }
function closeModal(id) { $(id).hidden = true; }

// ---------- chat actions ----------
async function selectChat(id) {
  if (state.streaming) return;
  state.activeId = id;
  const { chat } = await api(`/api/chats/${id}`);
  state.activeChat = chat;
  $('chatTitle').textContent = chat.title;
  renderChatList();
  renderModeSelect();
  renderMessages();
  $('sidebar').classList.remove('open');
}

async function newChat() {
  if (state.streaming) return;
  const { chat } = await api('/api/chats', { method: 'POST', body: { mode: state.settings.defaultMode || 'all' } });
  state.chats.unshift({ id: chat.id, title: chat.title, mode: chat.mode, createdAt: chat.createdAt, updatedAt: chat.updatedAt });
  state.activeId = chat.id;
  state.activeChat = chat;
  $('chatTitle').textContent = chat.title;
  renderChatList();
  renderModeSelect();
  renderMessages();
  $('sidebar').classList.remove('open');
  $('input').focus();
}

function setBusy(busy) {
  state.streaming = busy;
  $('sendBtn').hidden = busy;
  $('stopBtn').hidden = !busy;
  $('input').disabled = busy;
}

async function sendMessage(text, opts = {}) {
  const content = String(text || '').trim();
  const attachments = opts.attachments || state.attachments;
  if ((!content && !attachments.length) || state.streaming) return;
  if (state.provider !== 'ollama' && !state.hasKey) {
    toast('Add a Gemini API key in Settings, or switch to Local (Ollama).');
    openModal('settingsModal');
    fillSettings();
    return;
  }
  if (!state.activeChat) await newChat();

  const input = $('input');
  input.value = '';
  autoSizeInput();

  if (!opts.attachments && (content.startsWith('/mode ') || content.startsWith('/remember '))) {
    try {
      const data = await api(`/api/chats/${state.activeId}/messages`, { method: 'POST', body: { content } });
      if (data.command === 'mode') {
        state.activeChat.mode = data.mode;
        renderModeSelect();
        toast(`Mode: ${state.modes[data.mode] || data.mode}`);
      } else if (data.command === 'remember') {
        state.memory.push(data.item);
        renderBrand();
        renderMemory();
        toast('Remembered ✓');
      }
    } catch (err) { toast(err.message); }
    return;
  }

  const mode = $('modeSelect').value;
  const userMsg = { role: 'user', content: content || `📎 ${attachments.map((a) => a.name).join(', ')}`, attachments };
  appendMessage(userMsg);
  const bubbleEl = appendMessage({ id: 'pending', role: 'assistant', content: '' }, true);
  setBusy(true);
  state.controller = new AbortController();

  let reply = '';
  try {
    const res = await fetch(`/api/chats/${state.activeId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, mode, attachments: attachments.map(({ id }) => ({ id })) }),
      signal: state.controller.signal,
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        const chunk = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 2);
        const line = chunk.split('\n').find((l) => l.startsWith('data:'));
        if (!line) continue;
        const ev = JSON.parse(line.slice(5).trim());
        if (ev.type === 'delta') {
          reply += ev.text;
          bubbleEl.querySelector('.bubble').innerHTML = renderMd(reply);
          scrollBottom();
        } else if (ev.type === 'error') {
          throw new Error(ev.message);
        } else if (ev.type === 'done') {
          bubbleEl.dataset.id = ev.message.id;
          bubbleEl.querySelector('.bubble').innerHTML = renderMd(ev.message.content);
          bubbleEl.insertAdjacentHTML('beforeend', `<div class="msg-actions">
            <button class="icon-btn" data-action="speak" title="Read aloud">🔊</button>
            <button class="icon-btn" data-action="copy" title="Copy">📋</button>
            <button class="icon-btn" data-action="regenerate" title="Regenerate">↻</button>
          </div>`);
          state.activeChat.messages.push({ role: 'user', ...userMsg }, ev.message);
          if (state.settings.autoSpeak) speakText(ev.message.content);
        }
      }
    }
    const summary = state.chats.find((c) => c.id === state.activeId);
    if (summary) {
      summary.title = state.activeChat.title = state.activeChat.messages[0]?.content.slice(0, 60) || summary.title;
      summary.updatedAt = new Date().toISOString();
      state.chats.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      $('chatTitle').textContent = state.activeChat.title;
      renderChatList();
    }
    if (!opts.attachments) {
      state.attachments = [];
      renderAttachments();
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      if (reply) bubbleEl.querySelector('.bubble').innerHTML = renderMd(reply + ' _(stopped)_');
    } else {
      bubbleEl.remove();
      const inner = document.querySelector('.messages-inner');
      inner?.querySelector('.msg.user:last-of-type')?.remove();
      toast(err.message);
    }
  } finally {
    state.controller = null;
    setBusy(false);
  }
}

async function regenerateLast() {
  if (state.streaming || !state.activeChat) return;
  const msgs = state.activeChat.messages;
  while (msgs.length && msgs[msgs.length - 1].role === 'assistant') msgs.pop();
  if (!msgs.length) return;
  const lastUser = msgs.pop();
  await api(`/api/chats/${state.activeId}`, { method: 'PATCH', body: { messages: msgs } });
  renderMessages();
  await sendMessage(lastUser.content, { attachments: lastUser.attachments || [] });
}

async function exportChat() {
  if (!state.activeChat) return;
  const text = `# ${state.activeChat.title}\n\n` + state.activeChat.messages
    .map((m) => `## ${m.role === 'user' ? 'You' : state.settings.name || 'AI'}\n\n${m.content}`)
    .join('\n\n---\n\n');
  const blob = new Blob([text], { type: 'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (state.activeChat.title || 'chat').replace(/[^a-z0-9 -_]/gi, '').slice(0, 50) + '.md';
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------- events ----------
function bindEvents() {
  $('newChatBtn').onclick = newChat;
  $('menuBtn').onclick = () => $('sidebar').classList.add('open');
  $('sidebarClose').onclick = () => $('sidebar').classList.remove('open');
  $('searchChats').oninput = (e) => { state.search = e.target.value; renderChatList(); };
  $('chatList').onclick = (e) => {
    const btn = e.target.closest('.chat-item');
    if (btn) selectChat(btn.dataset.id);
  };

  $('sendBtn').onclick = () => sendMessage($('input').value);
  $('stopBtn').onclick = () => state.controller?.abort();
  $('input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage($('input').value); }
  });
  $('input').addEventListener('input', autoSizeInput);

  $('attachBtn').onclick = () => $('fileInput').click();
  $('fileInput').onchange = (e) => addFiles(e.target.files);
  $('attachmentsBar').onclick = (e) => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    const [removed] = state.attachments.splice(Number(btn.dataset.remove), 1);
    if (removed) api(`/api/uploads/${encodeURIComponent(removed.id)}`, { method: 'DELETE' }).catch(() => {});
    renderAttachments();
  };
  $('micBtn').onclick = startListening;
  $('speakToggleBtn').onclick = () => {
    state.settings.autoSpeak = !state.settings.autoSpeak;
    updateSpeakToggle();
    if (!state.settings.autoSpeak) stopSpeaking();
    api('/api/settings', { method: 'POST', body: { autoSpeak: state.settings.autoSpeak } });
    toast(state.settings.autoSpeak ? 'Replies will be read aloud' : 'Voice playback off');
  };

  $('messages').addEventListener('click', async (e) => {
    const suggest = e.target.closest('.suggestion');
    if (suggest) { sendMessage(suggest.dataset.prompt); return; }
    const copyCode = e.target.closest('.copy-code');
    if (copyCode) {
      await navigator.clipboard.writeText(copyCode.dataset.code);
      copyCode.textContent = 'Copied ✓';
      setTimeout(() => { copyCode.textContent = 'Copy'; }, 1500);
      return;
    }
    const action = e.target.closest('[data-action]');
    if (!action) return;
    const bubble = action.closest('.msg');
    const text = bubble?.querySelector('.bubble')?.innerText || '';
    if (action.dataset.action === 'speak') {
      if (state.speaking) stopSpeaking(); else speakText(text);
    } else if (action.dataset.action === 'copy') {
      await navigator.clipboard.writeText(text);
      toast('Copied ✓');
    } else if (action.dataset.action === 'regenerate') {
      regenerateLast();
    }
  });

  $('modeSelect').onchange = async (e) => {
    if (!state.activeChat) return;
    state.activeChat.mode = e.target.value;
    await api(`/api/chats/${state.activeId}`, { method: 'PATCH', body: { mode: e.target.value } });
    renderChatList();
    toast(`Mode: ${state.modes[e.target.value]}`);
  };

  $('exportBtn').onclick = exportChat;
  $('deleteChatBtn').onclick = async () => {
    if (!state.activeId || !confirm('Delete this chat?')) return;
    await api(`/api/chats/${state.activeId}`, { method: 'DELETE' });
    state.chats = state.chats.filter((c) => c.id !== state.activeId);
    state.activeId = null;
    state.activeChat = null;
    $('chatTitle').textContent = 'New chat';
    renderChatList();
    renderModeSelect();
    renderMessages();
  };

  $('personaBtn').onclick = () => { fillPersona(); openModal('personaModal'); };
  $('settingsBtn').onclick = () => { fillSettings(); openModal('settingsModal'); };
  $('openPersonaFromSettings').onclick = () => { closeModal('settingsModal'); fillPersona(); openModal('personaModal'); };
  $('memoryBtn').onclick = () => { renderMemory(); openModal('memoryModal'); };
  $('themeBtn').onclick = async () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    state.settings.theme = next;
    await api('/api/settings', { method: 'POST', body: { theme: next } });
  };

  $('presetGrid').onclick = (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const p = PERSONA_PRESETS.find((x) => x.id === btn.dataset.preset);
    if (!p) return;
    state.selectedPreset = p.id;
    $('settingAvatar').value = p.avatar;
    $('settingName').value = p.name;
    $('settingPersona').value = p.persona;
    $('settingInstructions').value = p.customInstructions;
    $('personaMode').value = p.mode;
    renderPresets();
  };

  $('savePersonaBtn').onclick = async () => {
    try {
      const data = await api('/api/settings', {
        method: 'POST',
        body: {
          avatar: $('settingAvatar').value,
          name: $('settingName').value,
          persona: $('settingPersona').value,
          customInstructions: $('settingInstructions').value,
          defaultMode: $('personaMode').value,
        },
      });
      state.settings = data.settings;
      renderBrand();
      renderMessages();
      closeModal('personaModal');
      toast('Persona saved ✓');
    } catch (err) { toast(err.message); }
  };

  $('saveKeyBtn').onclick = async () => {
    try {
      const key = $('apiKey').value.trim();
      const data = await api('/api/key', { method: 'POST', body: { key } });
      state.hasKey = data.hasKey;
      renderBrand();
      $('apiKey').value = '';
      $('apiKey').placeholder = state.hasKey ? 'Saved (leave blank to keep)' : 'AIza…';
      toast(state.hasKey ? 'API key saved ✓' : 'API key cleared');
    } catch (err) { toast(err.message); }
  };

  $('saveSettingsBtn').onclick = async () => {
    try {
      const data = await api('/api/settings', {
        method: 'POST',
        body: {
          provider: $('settingProvider').value,
          model: $('settingModel').value,
          ollamaModel: $('settingOllamaModel').value,
          ollamaUrl: $('settingOllamaUrl').value,
          voiceLang: $('settingVoiceLang').value,
          autoSpeak: $('settingAutoSpeak').checked,
          voiceAutoSend: $('settingVoiceAutoSend').checked,
        },
      });
      state.settings = data.settings;
      state.provider = data.settings.provider || 'gemini';
      renderBrand();
      closeModal('settingsModal');
      toast('Settings saved ✓');
    } catch (err) { toast(err.message); }
  };
  $('settingProvider').onchange = syncProviderUi;
  $('refreshOllamaBtn').onclick = refreshOllamaModels;

  $('addMemoryBtn').onclick = async () => {
    const text = $('memoryInput').value.trim();
    if (!text) return;
    const data = await api('/api/memory', { method: 'POST', body: { text } });
    state.memory = data.memory;
    $('memoryInput').value = '';
    renderBrand();
    renderMemory();
    toast('Remembered ✓');
  };
  $('memoryInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('addMemoryBtn').click(); });
  $('memoryList').onclick = async (e) => {
    const btn = e.target.closest('[data-del]');
    if (!btn) return;
    const data = await api(`/api/memory/${btn.dataset.del}`, { method: 'DELETE' });
    state.memory = data.memory;
    renderBrand();
    renderMemory();
  };

  document.querySelectorAll('[data-close]').forEach((b) => {
    b.onclick = () => closeModal(b.dataset.close);
  });
  document.querySelectorAll('.modal-backdrop').forEach((m) => {
    m.onclick = (e) => { if (e.target === m) m.hidden = true; };
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); newChat(); }
    if (e.key === 'Escape') document.querySelectorAll('.modal-backdrop').forEach((m) => { m.hidden = true; });
  });
}

async function init() {
  const data = await api('/api/state');
  state.settings = data.settings;
  state.chats = data.chats;
  state.memory = data.memory;
  state.hasKey = data.hasKey;
  state.provider = data.provider || data.settings?.provider || 'gemini';
  state.modes = data.modes;
  applyTheme(state.settings.theme);
  renderBrand();
  renderChatList();
  renderModeSelect();
  renderMessages();
  renderAttachments();
  bindEvents();
}

init().catch((err) => toast('Failed to load: ' + err.message));
