# 🍅 Pomodoro Study Timer

A clean, zero-dependency Pomodoro timer for study sessions — built during **Day 3 of my 100 Days of Building** challenge as a freshman at Hawassa University. No npm install, no build step, no accounts, no tracking: open `index.html` in any browser.

## Features

- ⏱️ **Focus / short break / long break** modes with automatic switching (long break every 4th focus session)
- 🟠 **Countdown ring** that drains as you work, plus countdown in the browser tab title
- ✅ **Task list** — pick a task to focus on; completed sessions remember its name
- 📊 **Stats** — focus sessions today, focus minutes today, total sessions, study-day streak
- 📜 **Recent sessions** history saved in `localStorage`
- 🔔 **Sound alert** via the Web Audio API (no audio files, toggleable)
- ⚙️ **Custom durations** (focus 1–180 min, breaks 1–60 min)
- ☀️ **Dark / light theme**, remembers your choice
- ⌨️ **Shortcuts:** `Space` = start/pause, `R` = reset

## Quick start

```bash
# Just open it — works offline (file://) and on GitHub Pages
xdg-open index.html
```

**Live site:** https://mr-bini.github.io/pomodoro-timer/

## Project layout

| File | Purpose |
|---|---|
| `index.html`, `styles.css` | Static UI |
| `timer-core.js` | Pure helpers (formatting, stats, mode rules) — shared with tests |
| `app.js` | Timer loop, tasks, sound, localStorage |
| `tests/timer.test.js` | Unit tests using built-in `node:test` |

## Tests

```bash
node --test tests/*.test.js
```

Requires Node 18+ for tests only — the app itself needs nothing but a browser.

## Privacy

Everything (tasks, settings, session history) stays in your browser's `localStorage`. No server, no analytics, no external requests.

---

Part of my [100 Days of Building](https://github.com/mr-bini/100-days-of-code) challenge · [live streak dashboard](https://mr-bini.github.io/streak-dashboard/) · MIT licensed.
