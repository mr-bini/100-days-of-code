# 🟢 100 Days of Building

**A real, no-shortcuts challenge to build, learn and push something to GitHub every day for 100 days.**

Started **December 30, 2026** · Biniyam ([mr-bini](https://github.com/USER)) · Hawassa University 🇪🇹

This repository is the **public record** of the challenge: one log entry per day of real work. The actual code and notes live in the project repositories linked below.

---

## 📜 The rules

1. **Real work only.** Every commit must be something real — a feature, a bug fix, study notes, an exercise, documentation. No empty commits, no back-dating, no copy-paste filler.
2. **Push every day.** A local commit does not color the contribution graph; it has to be pushed to GitHub on the default branch.
3. **Log it.** One command creates the day's note and updates the dashboard (below).
4. **Missed a day?** Life happens — don't quit, just don't miss twice. The streak counter reads the real dates in the log files, so it always tells the truth.
5. **The graph is a side effect.** The goal is to become genuinely dangerous with code.

---

## 📊 Dashboard

<!-- DASHBOARD:START -->

- **Days logged:** 3 / 100
- **Current streak:** 🔥 **3 day(s)**
- **Longest streak:** 3 day(s)
- **Total focused time:** 420 min (~7.0 h)
- **Last updated:** 2027-01-01

> Streak counts consecutive calendar days that have a day folder. Push every day so the green squares appear on GitHub.

<!-- DASHBOARD:END -->

---

## ✍️ Log today's work

```bash
cd ~/100-days-of-code
python3 scripts/log.py "Project or day title" \
  "What you actually did" --repo my-repo --copy-from ~/my-repo --minutes 90
```

This creates `Day #NN - Project Name/` right here in the repo root, copies the project's code into it (via `--copy-from`, respecting its `.gitignore`), refreshes the table below, commits and pushes. Add `--no-push` to commit locally only.

> You can also just tell your AI assistant **"log today's challenge day"** and it will run this for you.

---

## 🗺️ The plan

See **[`roadmap/100-day-plan.md`](roadmap/100-day-plan.md)** — a personalized 14-week plan built around the real projects on this machine and your MATH1011 course.

---

## 📦 Projects in this challenge

| Project | What it is | Repository |
|---|---|---|
| **personal-chatbot** | Zero-dependency, local-first AI chatbot — Ollama/Gemini, voice, uploads, memory | [mr-bini/personal-chatbot](https://github.com/mr-bini/personal-chatbot) |
| **edx-tui** | Terminal client for the Hawassa University LMS — courses, quizzes, PDF & video | [mr-bini/edx-tui](https://github.com/mr-bini/edx-tui) |
| **math1011-notes** | MATH1011 Mathematics for Natural Sciences — course notes | [mr-bini/math1011-notes](https://github.com/mr-bini/math1011-notes) |
| **math-tutor** | Chapter 3 progress and worked examples | [mr-bini/math-tutor](https://github.com/mr-bini/math-tutor) |

_Repositories are linked as they get published; an entry before a repo exists simply records the work locally._

---

## 📅 Log entries

<!-- ENTRIES:START -->

| Day | Date | Folder | Project | Minutes |
|---:|---|---|---|---:|
| Day #01 | 2026-12-30 | [Day #01 - Personal AI Chatbot](Day%20%2301%20-%20Personal%20AI%20Chatbot/README.md) | personal-chatbot | 150 |
| Day #02 | 2026-12-31 | [Day #02 - Streak Dashboard](Day%20%2302%20-%20Streak%20Dashboard/README.md) | streak-dashboard | 120 |
| Day #03 | 2027-01-01 | [Day #03 - Pomodoro Study Timer](Day%20%2303%20-%20Pomodoro%20Study%20Timer/README.md) | pomodoro-timer | 150 |

<!-- ENTRIES:END -->

---

## 📄 License

The code and scripts in this tracker are released under the [MIT License](LICENSE). The linked course notes remain the property of their respective authors.
