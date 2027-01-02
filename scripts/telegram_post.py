#!/usr/bin/env python3
"""Post journey updates to the @benjamin_w_1 Telegram channel.

Token is read from ~/.telegram_bot_token (chmod 600) or env TELEGRAM_BOT_TOKEN.
The bot must be an admin of the channel with "Post Messages" permission.

Usage:
    python3 scripts/telegram_post.py --welcome
    python3 scripts/telegram_post.py --day 3
    python3 scripts/telegram_post.py --dry-run --welcome
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import sys
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHANNEL = "@benjamin_w_1"
TOKEN_FILE = pathlib.Path.home() / ".telegram_bot_token"


def get_token() -> str:
    if TOKEN_FILE.exists():
        return TOKEN_FILE.read_text(encoding="utf-8").strip()
    return os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()


def dashboard_stats() -> dict:
    path = ROOT.parent / "streak-dashboard" / "data" / "streak.json"
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            pass
    return {}


def day_folder(day: int) -> tuple[pathlib.Path | None, str]:
    for folder in sorted(ROOT.iterdir()):
        match = re.match(rf"^Day #{day:02d} - (.+)$", folder.name)
        if folder.is_dir() and match:
            return folder, match.group(1)
    return None, ""


def welcome_message() -> str:
    stats = dashboard_stats().get("stats", {})
    streak = stats.get("current_streak", 3)
    return f"""👋 Welcome to my 100-day building journey!

I'm Biniyam — first-year Mathematics for Natural Sciences student at Hawassa University 🇪🇹. I'm learning to code by building small, real projects every day and pushing them to GitHub. No fake commits — just real work.

🔥 Streak: {streak} / 100 days
🟩 Day #01 — Personal AI Chatbot
🟩 Day #02 — Streak Dashboard (live site)
🟩 Day #03 — Pomodoro Study Timer (live site)

📦 All days + code: https://github.com/mr-bini/100-days-of-code
📊 Live streak dashboard: https://mr-bini.github.io/streak-dashboard
🐙 GitHub: https://github.com/mr-bini

Follow along — a new project every day. 🚀"""


def day_message(day: int) -> str:
    folder, title = day_folder(day)
    if not folder:
        raise SystemExit(f"Day #{day:02d} folder not found in {ROOT}")
    readme = (folder / "README.md").read_text(encoding="utf-8")
    match = re.search(r"## What I did\s*\n+(.*?)(?=\n## |\n---|\Z)", readme, re.S)
    did = " ".join(match.group(1).split())[:320] if match else ""
    streak = dashboard_stats().get("stats", {}).get("current_streak", "?")
    link = (
        "https://github.com/mr-bini/100-days-of-code/tree/main/"
        + urllib.parse.quote(folder.name)
    )
    return f"""Day #{day:02d} / 100 🔥 — {title}

📝 {did}

📂 Code: {link}
📊 Streak: {streak} day(s)

#100DaysOfCode #BuildInPublic"""


def send(text: str, token: str, dry_run: bool = False) -> int:
    if dry_run or not token:
        print("=== MESSAGE (NOT SENT) ===")
        print(text)
        if not token:
            print("\n⚠️  No bot token found at ~/.telegram_bot_token", file=sys.stderr)
        return 0
    body = urllib.parse.urlencode(
        {"chat_id": CHANNEL, "text": text}
    ).encode()
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        result = json.loads(resp.read().decode())
    if not result.get("ok"):
        print("Telegram error:", result.get("description"), file=sys.stderr)
        return 1
    print(f"✅ Posted to {CHANNEL} (message {result['result']['message_id']})")
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Post to @benjamin_w_1")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--welcome", action="store_true", help="Post the welcome message")
    group.add_argument("--day", type=int, help="Post a summary of Day #NN")
    group.add_argument("--text", help="Send a custom message")
    parser.add_argument("--dry-run", action="store_true", help="Print only, do not send")
    args = parser.parse_args(argv)

    if args.text:
        text = args.text
    elif args.welcome:
        text = welcome_message()
    else:
        text = day_message(args.day)
    return send(text, get_token(), args.dry_run)


if __name__ == "__main__":
    sys.exit(main())
