#!/usr/bin/env python3
"""Daily logger for the 100-days-of-code challenge.

Creates day-NNN.md in the repo root, refreshes the README dashboard and entry table,
then commits and (when an `origin` remote exists) pushes.

Usage:
    python3 scripts/log.py "Short title" ["What I did ..."] \\
        [--repo NAME] [--minutes N] [--no-push]
"""
from __future__ import annotations

import argparse
import datetime as dt
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DAYS_DIR = ROOT
README = ROOT / "README.md"

DAY_FILE_RE = re.compile(r"day-(\d+)\.md$")
DATE_RE = re.compile(r"^date:\s*(\d{4}-\d{2}-\d{2})\s*$", re.M)
TITLE_RE = re.compile(r'^title:\s*"(.*?)"\s*$', re.M)
REPO_RE = re.compile(r'^repo:\s*"?(.*?)"?\s*$', re.M)
MIN_RE = re.compile(r"^minutes:\s*(\d+)\s*$", re.M)

DASH_START = "<!-- DASHBOARD:START -->"
DASH_END = "<!-- DASHBOARD:END -->"
ENT_START = "<!-- ENTRIES:START -->"
ENT_END = "<!-- ENTRIES:END -->"


# --------------------------------------------------------------------------- #
# Reading entries
# --------------------------------------------------------------------------- #
def existing_entries():
    entries = []
    if not DAYS_DIR.exists():
        return entries
    for path in sorted(DAYS_DIR.glob("day-*.md")):
        match = DAY_FILE_RE.search(path.name)
        if not match:
            continue
        text = path.read_text(encoding="utf-8")

        def grab(rx, default=""):
            m = rx.search(text)
            return m.group(1).strip() if m else default

        entries.append(
            {
                "day": int(match.group(1)),
                "date": grab(DATE_RE),
                "title": grab(TITLE_RE),
                "repo": grab(REPO_RE),
                "minutes": int(grab(MIN_RE, "0") or 0),
                "path": path,
            }
        )
    return sorted(entries, key=lambda e: e["day"])


def streak_info(entries):
    dates = set()
    for e in entries:
        try:
            dates.add(dt.date.fromisoformat(e["date"]))
        except ValueError:
            continue

    today = dt.date.today()
    # If today has no entry yet, the streak is still alive until the day ends:
    # start counting from yesterday.
    cursor = today if today in dates else today - dt.timedelta(days=1)
    current = 0
    while cursor in dates:
        current += 1
        cursor -= dt.timedelta(days=1)

    longest = run = 0
    previous = None
    for day in sorted(dates):
        if previous is not None and (day - previous).days == 1:
            run += 1
        else:
            run = 1
        longest = max(longest, run)
        previous = day

    total_minutes = sum(e["minutes"] for e in entries)
    return current, longest, len(dates), total_minutes


# --------------------------------------------------------------------------- #
# README rendering
# --------------------------------------------------------------------------- #
def render_dashboard(entries):
    current, longest, total, minutes = streak_info(entries)
    hours = minutes / 60
    return (
        f"- **Days logged:** {total} / 100\n"
        f"- **Current streak:** 🔥 **{current} day(s)**\n"
        f"- **Longest streak:** {longest} day(s)\n"
        f"- **Total focused time:** {minutes} min"
        + (f" (~{hours:.1f} h)" if minutes >= 60 else "")
        + "\n"
        f"- **Last updated:** {dt.date.today().isoformat()}\n\n"
        "> Streak counts consecutive calendar days that have a log entry. "
        "Push every day so the green squares appear on GitHub."
    )


def render_table(entries):
    lines = [
        "| Day | Date | Title | Project | Minutes |",
        "|---:|---|---|---|---:|",
    ]
    for e in entries:
        title = e["title"].replace("|", "\\|") or "—"
        repo = e["repo"].replace("|", "\\|") or "—"
        link = f"[day-{e['day']:03d}](day-{e['day']:03d}.md)"
        mins = str(e["minutes"]) if e["minutes"] else "—"
        lines.append(
            f"| {link} | {e['date']} | {title} | {repo} | {mins} |"
        )
    return "\n".join(lines)


def replace_block(text, start, end, content):
    pattern = re.compile(
        re.escape(start) + r".*?" + re.escape(end), re.DOTALL
    )
    replacement = f"{start}\n\n{content}\n\n{end}"
    if pattern.search(text):
        return pattern.sub(lambda _m: replacement, text, count=1)
    return text.rstrip() + "\n\n" + replacement + "\n"


def update_readme(entries):
    if README.exists():
        text = README.read_text(encoding="utf-8")
    else:
        text = "# 100 Days of Code\n"
    text = replace_block(text, DASH_START, DASH_END, render_dashboard(entries))
    text = replace_block(text, ENT_START, ENT_END, render_table(entries))
    README.write_text(text, encoding="utf-8")


# --------------------------------------------------------------------------- #
# Git
# --------------------------------------------------------------------------- #
def git(*args):
    return subprocess.run(
        ["git", "-C", str(ROOT), *args],
        capture_output=True,
        text=True,
    )


def commit_and_push(day, title, no_push):
    inside = git("rev-parse", "--is-inside-work-tree")
    if inside.returncode != 0:
        print("ℹ️  Not a git repository yet — log file saved, skipping commit.")
        return

    git("add", "-A")
    message = f"Day {day:03d}: {title}"
    committed = git("commit", "-m", message)
    if committed.returncode != 0:
        # Nothing to commit is not fatal.
        print(committed.stdout.strip() or committed.stderr.strip())

    remote = git("remote", "get-url", "origin")
    if no_push:
        print("ℹ️  --no-push given; committed locally only.")
    elif remote.returncode != 0:
        print("ℹ️  No `origin` remote yet — committed locally. "
              "Push once the GitHub repo exists.")
    else:
        pushed = git("push")
        if pushed.returncode == 0:
            print("🚀 Pushed to GitHub.")
        else:
            print("⚠️  Commit saved, but push failed:")
            print(pushed.stderr.strip() or pushed.stdout.strip())


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #
def main(argv=None):
    parser = argparse.ArgumentParser(description="Log a 100-days challenge day.")
    parser.add_argument("title", help="Short title for today, e.g. 'Pushed chatbot'")
    parser.add_argument("body", nargs="?", default="", help="What you did (optional)")
    parser.add_argument("--repo", default="", help="Main project, e.g. personal-chatbot")
    parser.add_argument("--minutes", type=int, default=0, help="Minutes spent")
    parser.add_argument("--no-push", action="store_true", help="Commit but do not push")
    args = parser.parse_args(argv)

    DAYS_DIR.mkdir(parents=True, exist_ok=True)
    entries = existing_entries()
    today = dt.date.today().isoformat()

    for e in entries:
        if e["date"] == today:
            print(
                f"⚠️  Today ({today}) is already logged as "
                f"day-{e['day']:03d}. Edit that file instead, or log tomorrow."
            )
            return 1

    day = (max((e["day"] for e in entries), default=0)) + 1
    safe_title = args.title.replace('"', "'")
    body = args.body.strip() or "- "

    content = f"""---
day: {day}
date: {today}
title: "{safe_title}"
repo: "{args.repo}"
minutes: {args.minutes}
---

# Day {day:03d} — {safe_title}

## What I did

{body}

## What I learned

- 

## Next up

- 
"""
    log_path = DAYS_DIR / f"day-{day:03d}.md"
    log_path.write_text(content, encoding="utf-8")

    entries = existing_entries()
    update_readme(entries)
    current, longest, total, minutes = streak_info(entries)

    print(f"✅ Created {log_path.relative_to(ROOT)}")
    print(f"🔥 Streak: {current} day(s) | total logged: {total}/100")

    commit_and_push(day, safe_title, args.no_push)
    return 0


if __name__ == "__main__":
    sys.exit(main())
