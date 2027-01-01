(function () {
  "use strict";

  const C = window.TimerCore;
  const KEY = "pomodoro.v1";
  const LABELS = { focus: "FOCUS", short: "SHORT BREAK", long: "LONG BREAK" };
  const CIRC = 2 * Math.PI * 104;

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
      const d = saved.durations || {};
      return {
        durations: {
          focus: C.parseMinutes(d.focus, 25, 1, 180),
          short: C.parseMinutes(d.short, 5, 1, 60),
          long: C.parseMinutes(d.long, 15, 1, 60),
        },
        sound: saved.sound !== false,
        theme: saved.theme === "light" ? "light" : "dark",
        sessions: Array.isArray(saved.sessions) ? saved.sessions : [],
        tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
      };
    } catch (_) {
      return {
        durations: { focus: 25, short: 5, long: 15 },
        sound: true,
        theme: "dark",
        sessions: [],
        tasks: [],
      };
    }
  }

  const state = load();
  let mode = "focus";
  let total = state.durations.focus * 60;
  let remaining = total;
  let running = false;
  let deadline = 0;
  let ticker = null;
  let activeTaskId = null;
  let toastTimer = null;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {}
  }

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
  }

  function beep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (_) {}
  }

  function renderTimer() {
    $("display").textContent = C.formatTime(remaining);
    $("mode-label").textContent = LABELS[mode];
    document.body.setAttribute("data-mode", mode);
    const pct = C.progressPercent(remaining, total);
    $("ring-progress").style.strokeDasharray = String(CIRC);
    $("ring-progress").style.strokeDashoffset = String(CIRC * (1 - pct / 100));
    $("start-btn").textContent = running ? "⏸ Pause" : "▶ Start";
    document.title = running
      ? `${C.formatTime(remaining)} · ${LABELS[mode]} · Pomodoro`
      : "Pomodoro Study Timer · @mr-bini";
    const task = state.tasks.find((t) => t.id === activeTaskId);
    $("active-task").textContent = task ? `📌 ${task.name}` : "";
  }

  function stop() {
    running = false;
    if (ticker) clearInterval(ticker);
    ticker = null;
  }

  function start() {
    running = true;
    deadline = Date.now() + remaining * 1000;
    ticker = setInterval(tick, 250);
    renderTimer();
  }

  function pause() {
    remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    stop();
    renderTimer();
  }

  function tick() {
    remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    renderTimer();
    if (remaining <= 0) complete();
  }

  function focusCount() {
    return state.sessions.filter((s) => s.mode === "focus").length;
  }

  function complete() {
    stop();
    if (state.sound) beep();
    let next = "focus";
    if (mode === "focus") {
      const task = state.tasks.find((t) => t.id === activeTaskId);
      state.sessions.push({
        completedAt: new Date().toISOString(),
        mode: "focus",
        minutes: state.durations.focus,
        task: task ? task.name : "",
      });
      save();
      renderStats();
      renderHistory();
      next = C.nextMode("focus", focusCount(), 4);
      toast("🍅 Focus session complete! Time for a break.");
    } else {
      next = "focus";
      toast("☕ Break over — ready to focus?");
    }
    setMode(next, false);
  }

  function setMode(next, resetRunning = true) {
    if (resetRunning) stop();
    mode = next;
    total = state.durations[mode] * 60;
    remaining = total;
    document.querySelectorAll(".tab").forEach((t) =>
      t.classList.toggle("active", t.dataset.mode === mode)
    );
    renderTimer();
  }

  // ---- Theme & settings ---------------------------------------------------
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    $("theme-toggle").textContent = state.theme === "dark" ? "☀️" : "🌙";
  }
  applyTheme();
  $("theme-toggle").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme();
    save();
  });

  ["focus", "short", "long"].forEach((m) => {
    $("set-" + m).value = state.durations[m];
    $("set-" + m).addEventListener("change", (e) => {
      const max = m === "focus" ? 180 : 60;
      state.durations[m] = C.parseMinutes(e.target.value, state.durations[m], 1, max);
      e.target.value = state.durations[m];
      save();
      if (!running && mode === m) setMode(m, false);
    });
  });
  $("set-sound").checked = state.sound;
  $("set-sound").addEventListener("change", (e) => {
    state.sound = e.target.checked;
    save();
  });

  // ---- Controls -----------------------------------------------------------
  $("start-btn").addEventListener("click", () => (running ? pause() : start()));
  $("reset-btn").addEventListener("click", () => {
    setMode(mode);
    toast("Timer reset");
  });
  $("skip-btn").addEventListener("click", () => {
    stop();
    const next = mode === "focus" ? C.nextMode("focus", focusCount() + 1, 4) : "focus";
    setMode(next, false);
    toast(`Switched to ${LABELS[next].toLowerCase()}`);
  });
  document.querySelectorAll(".tab").forEach((t) =>
    t.addEventListener("click", () => setMode(t.dataset.mode))
  );

  document.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "summary") return;
    if (e.code === "Space") {
      e.preventDefault();
      running ? pause() : start();
    }
    if (e.key.toLowerCase() === "r") setMode(mode);
  });

  // ---- Tasks --------------------------------------------------------------
  function renderTasks() {
    const ul = $("tasks");
    if (!state.tasks.length) {
      ul.innerHTML = '<li class="empty">No tasks yet — add one above.</li>';
      return;
    }
    ul.innerHTML = state.tasks
      .map(
        (t) => `<li class="task${t.done ? " done" : ""}${t.id === activeTaskId ? " active" : ""}">
          <button type="button" data-act="toggle" data-id="${esc(t.id)}" title="Mark done">${t.done ? "☑" : "☐"}</button>
          <span class="task-name" data-act="select" data-id="${esc(t.id)}">${esc(t.name)}</span>
          <button type="button" data-act="delete" data-id="${esc(t.id)}" title="Delete">✕</button>
        </li>`
      )
      .join("");
  }

  $("tasks").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.dataset.id;
    const act = btn.dataset.act;
    if (act === "select") activeTaskId = activeTaskId === id ? null : id;
    if (act === "toggle") {
      const t = state.tasks.find((x) => x.id === id);
      if (t) t.done = !t.done;
    }
    if (act === "delete") {
      state.tasks = state.tasks.filter((x) => x.id !== id);
      if (activeTaskId === id) activeTaskId = null;
    }
    save();
    renderTasks();
    renderTimer();
  });

  $("task-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("task-input");
    const name = input.value.trim();
    if (!name) return;
    const id = window.crypto && crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now());
    state.tasks.unshift({ id, name, done: false });
    if (!activeTaskId) activeTaskId = id;
    input.value = "";
    save();
    renderTasks();
    renderTimer();
  });

  // ---- Stats & history ----------------------------------------------------
  function renderStats() {
    const s = C.computeStats(state.sessions);
    const cards = [
      { value: String(s.todayCount), label: "Focus sessions today", hot: true },
      { value: `${s.todayMinutes}<small> min</small>`, label: "Focus time today" },
      { value: String(s.total), label: "Total focus sessions" },
      { value: `🔥 ${s.streak}`, label: "Study streak (days)" },
    ];
    $("stats").innerHTML = cards
      .map(
        (c) => `<div class="stat${c.hot ? " hot" : ""}"><div class="value">${c.value}</div><div class="label">${esc(c.label)}</div></div>`
      )
      .join("");
  }

  function renderHistory() {
    const recent = [...state.sessions].reverse().slice(0, 10);
    if (!recent.length) {
      $("history").innerHTML =
        '<p class="empty">No completed focus sessions yet. Start your first one!</p>';
      return;
    }
    $("history").innerHTML = recent
      .map((s) => {
        const when = new Date(s.completedAt);
        const label = isNaN(when)
          ? ""
          : when.toLocaleString(undefined, {
              month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
            });
        return `<div class="history-row"><span>🍅 ${s.minutes} min${s.task ? " · " + esc(s.task) : ""}</span><span class="when">${esc(label)}</span></div>`;
      })
      .join("");
  }

  renderTasks();
  renderStats();
  renderHistory();
  setMode("focus", false);
})();
