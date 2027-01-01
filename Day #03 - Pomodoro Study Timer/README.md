---
day: 3
date: 2027-01-01
title: "Pomodoro Study Timer"
repo: "pomodoro-timer"
minutes: 150
---

# Day #03 — Pomodoro Study Timer

🔗 **Repository:** https://github.com/mr-bini/pomodoro-timer  
🌐 **Live site:** https://mr-bini.github.io/pomodoro-timer/

## What I did

Built a brand-new zero-dependency web app from scratch: `pomodoro-timer`. Focus/short/long break modes with a draining SVG countdown ring, task list, daily focus stats, study-day streak, session history, Web Audio alert, custom durations, dark/light theme and keyboard shortcuts. Wrote 6 unit tests with `node:test`, caught and fixed a timezone bug in the streak calculation, added CI, published publicly and enabled GitHub Pages.

## What I learned

- Using `Date.now()` deadlines instead of decrementing a counter avoids timer drift when a tab is throttled.
- UTC vs local midnight matters when computing day streaks — unit tests caught a real timezone bug.

## Next up

- Use the timer for real study sessions and push `edx-tui` next.

---

## 📂 Code in this folder

All source files from [`pomodoro-timer`](https://github.com/mr-bini/pomodoro-timer) are right here — `index.html`, `styles.css`, `timer-core.js`, `app.js`, `tests/`, etc. Setup notes are in [`PROJECT-README.md`](PROJECT-README.md).

---

🖼️ _Screenshot: https://mr-bini.github.io/pomodoro-timer/_
