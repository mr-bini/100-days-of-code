---
day: 2
date: 2026-12-31
title: "Streak Dashboard"
repo: "streak-dashboard"
minutes: 120
---

# Day #02 — Streak Dashboard

🔗 **Repository:** https://github.com/mr-bini/streak-dashboard  
🌐 **Live site:** https://mr-bini.github.io/streak-dashboard/

## What I did

Built a brand-new zero-dependency web app from scratch: `streak-dashboard`. `build.py` parses the challenge logs, computes streaks and generates `data/streak.json` + `data/streak-data.js`; vanilla HTML/CSS/JS UI with stat cards, 16-week heatmap, roadmap progress, recent-day timeline, project cards and dark/light theme. Added 6 unit tests and GitHub Actions CI, caught and fixed a heatmap date-range bug, and enabled GitHub Pages.

## What I learned

- How to generate static data from Markdown frontmatter and bundle it as JS so a page works offline (`file://`) without `fetch()` CORS problems.
- How to enable GitHub Pages from the `main` branch and verify a deployment with CI.

## Next up

- Keep the dashboard data refreshed after every logged day.

---

## 📂 Code in this folder

All source files from [`streak-dashboard`](https://github.com/mr-bini/streak-dashboard) are right here — `index.html`, `styles.css`, `app.js`, `build.py`, `tests/`, etc. Setup notes are in [`PROJECT-README.md`](PROJECT-README.md).

---

🖼️ _Screenshot: https://mr-bini.github.io/streak-dashboard/_
