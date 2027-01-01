#!/usr/bin/env python3
"""Daily logger for the 100-days-of-code challenge.

Creates a folder `Day #NN - <Title>/README.md` in the repo root (like the
100-days-of-javascript style), refreshes the README dashboard and day table,
then commits and pushes.

Usage:
    python3 scripts/log.py "Project or day title" ["What you did ..."] \
        [--repo NAME] [--minutes N] [--no-push]
"""
from __future__ import annotations

import argparse
import datetime as dt
import re
import shutil
import subprocess
import sys
import urllib.parse
from pathlib import Path


def copy_project_code(src: Path, dst: Path) -> list[str]:
    """Copy a project's source files into a day folder, respecting .gitignore."""
    ignore_names = {".git", "__pycache__", ".DS_Store", "Thumbs.db"}
    gitignore = src / ".gitignore"
    if gitignore.exists():
        for raw in gitignore.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "*" in line:
                continue
            line = line.rstrip("/").lstrip("/")
            if "/" in line:  # nested path patterns are not needed here
                continue
            ignore_names.add(line)

    def suffix_ignored(name: str) -> bool:
        return name in ignore_names or name.endswith((".pyc", ".pyo", ".swp"))

    copied = []
    for item in sorted(src.iterdir()):
        if suffix_ignored(item.name):
            continue
        target = dst / ("PROJECT-README.md" if item.name == "README.md" else item.name)
        if item.is_dir():
            shutil.copytree(
                item, target,
                ignore=lambda _d, names: [n for n in names if suffix_ignored(n)],
                dirs_exist_ok=True,
            )
        else:
            shutil.copy2(item, target)
        copied.append(target.name)
    return copied

ROOT = Path(__file__).resolve().parent.parent
README = ROOT / "README.md"

FOLDER_RE = re.compile(r"^Day #(\d+) - (.+)$")
DAY_FILE_RE = re.compile(r"day-(\d+)\.md$")
FRONTMATTER_RE = re.compile(r"\A---\s*\n(.*?)\n---\s*(?:\n|\Z)", re.DOTALL)
FIELD_RE = re.compile(r'^([a-z_]+):\s*"?([^"\n]*)"?\s*$', re.M)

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
def existing_entries() -> list[dict]:
    entries = []
    if not ROOT.exists():
        return entries

    # Current format: Day #NN - <Title>/README.md
    for folder in sorted(ROOT.iterdir()):
        match = FOLDER_RE.match(folder.name)
        if not folder.is_dir() or not match:
            continue
        readme = folder / "README.md"
        if not readme.exists():
            continue
        entry = parse_entry(readme, int(match.group(1)), folder.name)
        if entry:
            entries.append(entry)

    # Legacy format: day-NNN.md at root
    for path in sorted(ROOT.glob("day-*.md")):
        match = DAY_FILE_RE.search(path.name)
        if match:
            entry = parse_entry(path, int(match.group(1)), None)
            if entry:
                entries.append(entry)

    return sorted(entries, key=lambda e: e["day"])


def parse_entry(path: Path, day: int, folder: str | None) -> dict | None:
    text = path.read_text(encoding="utf-8")
    fm = FRONTMATTER_RE.match(text)
    if not fm:
        return None

    def grab(rx, default=""):
        m = rx.search(fm.group(1))
        return m.group(1).strip() if m else default

    return {
        "day": day,
        "date": grab(DATE_RE),
        "title": grab(TITLE_RE) or (folder or ""),
        "repo": grab(REPO_RE),
        "minutes": int(grab(MIN_RE, "0") or 0),
        "folder": folder,
        "path": path,
    }


def streak_info(entries: list[dict]):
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
def render_dashboard(entries: list[dict]) -> str:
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
        "> Streak counts consecutive calendar days that have a day folder. "
        "Push every day so the green squares appear on GitHub."
    )


def render_table(entries: list[dict]) -> str:
    lines = [
        "| Day | Date | Folder | Project | Minutes |",
        "|---:|---|---|---|---:|",
    ]
    for e in entries:
        title = e["title"].replace("|", "\\|") or "—"
        repo = e["repo"].replace("|", "\\|") or "—"
        if e["folder"]:
            target = urllib.parse.quote(f"{e['folder']}/README.md", safe="/")
            label = e["folder"].replace("|", "\\|")
            link = f"[{label}]({target})"
        else:
            link = f"[day-{e['day']:03d}](day-{e['day']:03d}.md)"
        mins = str(e["minutes"]) if e["minutes"] else "—"
        lines.append(
            f"| Day #{e['day']:02d} | {e['date']} | {link} | {repo} | {mins} |"
        )
    return "\n".join(lines)


def replace_block(text: str, start: str, end: str, content: str) -> str:
    pattern = re.compile(re.escape(start) + r".*?" + re.escape(end), re.DOTALL)
    replacement = f"{start}\n\n{content}\n\n{end}"
    if pattern.search(text):
        return pattern.sub(lambda _m: replacement, text, count=1)
    return text.rstrip() + "\n\n" + replacement + "\n"


def update_readme(entries: list[dict]) -> None:
    text = README.read_text(encoding="utf-8") if README.exists() else "# 100 Days of Code\n"
    text = replace_block(text, DASH_START, DASH_END, render_dashboard(entries))
    text = replace_block(text, ENT_START, ENT_END, render_table(entries))
    README.write_text(text, encoding="utf-8")


# --------------------------------------------------------------------------- #
# Git
# --------------------------------------------------------------------------- #
def git(*args):
    return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True)


def commit_and_push(day: int, title: str, no_push: bool) -> None:
    inside = git("rev-parse", "--is-inside-work-tree")
    if inside.returncode != 0:
        print("ℹ️  Not a git repository yet — folder saved, skipping commit.")
        return

    git("add", "-A")
    message = f"Day #{day:02d} - {title}"
    committed = git("commit", "-m", message)
    if committed.returncode != 0:
        print(committed.stdout.strip() or committed.stderr.strip())

    remote = git("remote", "get-url", "origin")
    if no_push:
        print("ℹ️  --no-push given; committed locally only.")
    elif remote.returncode != 0:
        print("ℹ️  No `origin` remote yet — committed locally. Push once the GitHub repo exists.")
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
def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Create a new challenge day folder.")
    parser.add_argument("title", help="Project / day name, e.g. 'edX Terminal Client'")
    parser.add_argument("body", nargs="?", default="", help="What you did (optional)")
    parser.add_argument("--repo", default="", help="Main repo name, e.g. edx-tui")
    parser.add_argument("--minutes", type=int, default=0, help="Minutes spent")
    parser.add_argument("--no-push", action="store_true", help="Commit but do not push")
    parser.add_argument(
        "--copy-from", type=Path,
        help="Local project folder whose code should be copied into the day folder",
    )
    parser.add_argument(
        "--post", action="store_true",
        help="Post this day to the @benjamin_w_1 Telegram channel",
    )
    args = parser.parse_args(argv)

    entries = existing_entries()
    today = dt.date.today().isoformat()

    for e in entries:
        if e["date"] == today:
            print(
                f"⚠️  Today ({today}) is already logged as "
                f"{e['folder'] or f'day-{e['day']:03d}'}. Edit that folder's README.md instead."
            )
            return 1

    day = (max((e["day"] for e in entries), default=0)) + 1
    safe_title = args.title.replace('"', "'").replace("/", "-").replace(":", "-").strip()
    folder_name = f"Day #{day:02d} - {safe_title}"
    folder = ROOT / folder_name
    folder.mkdir(parents=True, exist_ok=True)
    if args.copy_from:
        if not args.copy_from.is_dir():
            print(f"Error: --copy-from folder not found: {args.copy_from}", file=sys.stderr)
            return 1
        copied = copy_project_code(args.copy_from, folder)
        print(f"📂 Copied {len(copied)} project items into {folder_name}/")

    body = args.body.strip() or "- "
    repo_link = (
        f"🔗 **Repository:** https://github.com/mr-bini/{args.repo}\n\n"
        if args.repo else ""
    )
    content = f"""---
day: {day}
date: {today}
title: "{safe_title}"
repo: "{args.repo}"
minutes: {args.minutes}
---

# Day #{day:02d} — {safe_title}

{repo_link}## What I did

{body}

## What I learned

- 

## Next up

- 

---

🖼️ _Screenshot: add one here_
"""
    (folder / "README.md").write_text(content, encoding="utf-8")

    entries = existing_entries()
    update_readme(entries)
    current, longest, total, minutes = streak_info(entries)

    print(f"✅ Created {folder_name}/README.md")
    print(f"🔥 Streak: {current} day(s) | total logged: {total}/100")

    commit_and_push(day, safe_title, args.no_push)
    if args.post:
        poster = ROOT / "scripts" / "telegram_post.py"
        result = subprocess.run([sys.executable, str(poster), "--day", str(day)])
        if result.returncode != 0:
            print("⚠️  Telegram post failed (commit is saved)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
