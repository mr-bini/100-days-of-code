# 🗺️ The 100-Day Plan

This plan is built from the **real projects already on this computer**:

| Project | What it is |
|---|---|
| `personal-chatbot` | Zero-dependency Node.js AI chatbot — Ollama + Gemini, voice, file uploads, memory |
| `edx-tui` | Python/Textual terminal client for the Hawassa University LMS (courses, quizzes, PDF/video) |
| `notes` | 65+ MATH1011 course notes — Propositional Logic, Real/Complex Numbers, Functions, Analytic Geometry |
| `math-tutor` | Chapter 3 Functions tutoring progress — currently at polynomials & rational functions |

> **This plan is a menu, not a contract.** Exams, homework and life come first. On busy days pick a 15-minute task from the list at the bottom. The only hard rule: **the commit must be real work.**

---

## 🔁 The daily loop (45–90 minutes)

1. **Pick one task** below — or use real homework from your courses.
2. **Work inside the real project** (write code, notes, exercises, fixes).
3. **Commit in that project** with a clear message and **push**.
4. **Log the day** in this repo:

   ```bash
   cd ~/100-days-of-code
   python3 scripts/log.py "Short title" "What you actually did" --repo personal-chatbot --minutes 90
   ```

5. Done. If you commit in two repos in one day, that is fine — the log ties them together.

---

## 📈 Phase overview

| Days | Phase | Goal |
|---:|---|---|
| 1–7 | **Ship what you built** | Publish the existing projects and make them look professional |
| 8–28 | **Math notes + Python basics** | Finish MATH1011 chapters while building small math tools |
| 29–49 | **Level up `edx-tui`** | Tests, CI, features, a release worth showing |
| 50–63 | **Chatbot v2** | Automated tests, CI, and real features for the chatbot |
| 64–84 | **Tiny tools + CS foundations** | 10 useful CLI tools plus logic/set-theory programs |
| 85–100 | **Portfolio & share** | Portfolio site, profile README, write-ups, v1.0 releases |

---

## 🚀 Weeks 1–4 — exact first 28 days

### Week 1 (Days 1–7): Ship it

- [x] **Day 1:** Push `personal-chatbot` public + create this challenge repo.
- [ ] **Day 2:** Push `edx-tui`. First scan for secrets:
      `grep -rEi "password|sessionid|api_key|secret" src/` — confirm `~/.config/edx-tui/sessions.json` is **not** in the repo. Run `uv run pytest`. Add description + topics (`python`, `textual`, `tui`, `edx`, `hawassa-university`).
- [ ] **Day 3:** Push `notes` (repo name `math1011-notes`). Add a README linking to `INDEX.md`; add a `.gitignore` for OS junk. Course material — do **not** add an open-source license to the notes themselves.
- [ ] **Day 4:** Push `math-tutor`. Turn `PROGRESS.md` into a friendly README; add `lessons/` with 3 worked examples from section 3.4 (zeros of polynomials, Remainder Theorem, Factor Theorem).
- [ ] **Day 5:** Profile polish — create a profile README repo named exactly like your GitHub username; write a short bio, current projects and the streak; add descriptions/topics to every repo; pin your best 6.
- [ ] **Day 6:** Chatbot feature: extend Markdown export to "Download **all** chats" as one file, or add the `Ctrl/Cmd+K` new-chat shortcut if it is missing.
- [ ] **Day 7:** Weekly review — write `logs/week-1-review.md`: what shipped, what was hard, what is next.

### Week 2 (Days 8–14): Complex numbers + your first math CLI

Tied to `notes` Chapter 2, Sessions 4–9 (currently unfinished ○).

- [ ] **Day 8:** Notes Session 4 — the set of rational numbers (summary in your own words).
- [ ] **Day 9:** Notes Session 5 — the set of real numbers.
- [ ] **Day 10:** Notes Session 6 — the set of complex numbers.
- [ ] **Day 11:** Notes Session 7 — conjugate, modulus, inverses. Start `math-cli-tools/complex_calc.py` (add, multiply, conjugate, modulus from CLI args).
- [ ] **Day 12:** Notes Session 8 — argument/amplitude. Add `arg` to `complex_calc.py`.
- [ ] **Day 13:** Notes Session 9 — polar form. Add polar ↔ rectangular conversion.
- [ ] **Day 14:** Weekly review + push `math-cli-tools` with a README full of examples.

### Week 3 (Days 15–21): Induction, sequences, functions

- [ ] **Day 15:** Re-study mathematical induction; write 2 fully solved induction examples.
- [ ] **Day 16:** Build `sequences.py` — compute `1+2+…+n`, sum of squares, sum of cubes and verify the closed formulas numerically.
- [ ] **Day 17:** Functions chapter notes — definition, domain/range, vertical-line test.
- [ ] **Day 18:** Build `functions.py` — table of values for polynomial/rational functions.
- [ ] **Day 19:** Build a domain/range exercise generator with answers.
- [ ] **Day 20:** Build `svg_plot.py` — draw a function graph to an SVG file with no dependencies; test it on `x²`.
- [ ] **Day 21:** Weekly review + README with example output/images.

### Week 4 (Days 22–28): Polynomials & rational functions

Directly supports the math-tutor section 3.4 you are already working through.

- [ ] **Day 22:** `polynomial.py` — class with degree, leading coefficient, add/subtract/multiply.
- [ ] **Day 23:** Synthetic division function + tests.
- [ ] **Day 24:** Rational Root Theorem helper — list candidate roots and test each.
- [ ] **Day 25:** Remainder/Factor theorem checker — evaluate `P(a)` and report whether `(x−a)` is a factor.
- [ ] **Day 26:** Rational-function helper — domain, zeros, vertical/horizontal asymptotes.
- [ ] **Day 27:** Use the tools to write 5 worked examples for `math-tutor/lessons/` (division algorithm, conjugate roots, rational root theorem, rational graphs).
- [ ] **Day 28:** Week-4 review + tag `math-cli-tools` **v0.1.0**.

---

## 🛠️ Phase 2 (Days 29–49): Level up `edx-tui`

Work roughly in this order; split big items into multiple small commits.

1. Run `uv run pytest` — fix any failing or skipped test.
2. Add 5 edge-case tests to `tests/test_urls.py`.
3. Save one real course HTML page into `tests/fixtures/` and add parser tests against it.
4. Add GitHub Actions CI: `.github/workflows/ci.yml` running pytest on Python 3.11 and 3.12.
5. Add `ruff`; fix lint warnings in small, reviewable commits.
6. Feature: better filenames / index generation in `edx-tui export`.
7. Feature: show progress summary in `edx-tui courses`.
8. Add an `--version` flag.
9. Write `ARCHITECTURE.md` explaining `client / auth / parser / exporter / tui`.
10. Record a short terminal demo (try `vhs` or `asciinema`) and put it in the README.
11. Add `CONTRIBUTING.md` and issue templates.
12. Cut release **v0.2.0** with release notes.

## 💬 Phase 3 (Days 50–63): Chatbot v2

1. Add `node:test` tests for pure helpers (env-file parser, filename sanitizing, message trimming).
2. Add CI workflow: `node --check server.js` + tests.
3. Feature: rename a chat.
4. Feature: prompt-template library.
5. Feature: character/token counter.
6. Feature: export/import all data as a JSON backup.
7. Accessibility pass: labels, focus states, keyboard navigation.
8. README screenshots/GIF section.
9. Optional `Dockerfile` + compose notes for Ollama.
10. Cut release **v1.0.0**.

## 🧰 Phase 4 (Days 64–84): Tiny tools + CS foundations

Build these one at a time (one repo `tiny-tools` with a folder per tool is fine — commit each tool separately):

1. `photo-rename` — rename photos by date taken.
2. `heic-to-jpg` — batch HEIC/DNG → JPG converter wrapper (you already did this manually once).
3. `markdown-link-check` — check every link in the `notes` repo.
4. `notes-index` — regenerate `INDEX.md` from the folder tree.
5. `gpa-calculator` — Hawassa University grading scale.
6. `flashcards` — turn a notes markdown file into Q/A cards and quiz in the terminal.
7. `truth-table` — propositional-logic truth table generator (ties to Chapter 1!).
8. `set-ops` — union / intersection / difference / power set CLI.
9. `venn-svg` — draw 2–3 set Venn diagrams to SVG.
10. `streak-stats` — extend `scripts/log.py` stats into a standalone report.
11. `unit-converter`, `password-generator`, JSON `expense-tracker`, terminal `pomodoro`, weather CLI.

Each tool should have: a README with an example, `--help`, and at least one test or demo.

## 🌍 Phase 5 (Days 85–100): Portfolio & share

1. Build a simple portfolio site with **GitHub Pages**: hero, about, project cards, contact.
2. Finish your profile README with the streak and pinned projects.
3. Write 3 short articles (in-repo docs or dev.to):
   - *How I built a zero-dependency AI chatbot in Node*
   - *Building a terminal client for my university's LMS*
   - *How I version-control my university notes with Git*
4. Audit every repo: description, topics, license, no secrets, no `node_modules`.
5. Cut releases: chatbot **v1.0**, edx-tui **v0.2**, math-cli-tools **v0.1**.
6. **Day 100:** write `logs/day-100-retrospective.md` — stats, what you learned, before/after, and the next 100 days.

---

## ⏱️ Only 15 minutes today? Pick one of these

- Fix a typo or broken link in a README.
- Add one test case.
- Add a docstring/comment to a function you understand.
- Reorganize one notes folder and fix its index.
- Solve one textbook exercise and commit the solution.
- Add a missing `.gitignore`.
- Improve a repo description or add topics.
- Read one open-source project and write 3 notes about how it works.
- Write tomorrow's task list and commit it.

## 🚫 What does NOT count

- Empty commits (`git commit --allow-empty`) used only to paint the graph.
- Committing `node_modules/`, cookies, `.env` files, or personal data.
- Back-dating commits.
- Pushing a copied tutorial repo and presenting it as your own.

The contribution graph is a mirror of real work — **keep yours clean.**
