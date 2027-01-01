# Personal AI Chatbot

A private, all-in-one AI chatbot that runs locally on your computer. No npm packages, no build step — just Node.js 18+.

Supports two providers:
- **Local (Ollama, no API key)** — runs fully on your machine (private/offline). Default.
- **Gemini (free API key)** — Google Gemini over the internet.

## Start (local, no key)

1. Make sure Ollama is running with a model pulled:
   ```bash
   docker start ollama 2>/dev/null || docker run -d -v ollama:/root/.ollama -p 127.0.0.1:11434:11434 --name ollama ollama/ollama
   docker exec -it ollama ollama pull llama3.2:3b   # one-time download (~2 GB)
   ```
2. Run the app:
   ```bash
   cd personal-chatbot
   PORT=3456 node server.js
   ```
3. Open **http://127.0.0.1:3456**

> Note: port 3000 may be used by another service on this machine; use `PORT=3456` (or any free port).

## Start (Gemini, free key)

1. Get a free key: https://aistudio.google.com/apikey
2. Run the app (same as above), open it, go to **Settings → Provider = Gemini** → paste key → **Save key**.

## What it does

- **5 modes**: All-in-One, Assistant (planning/drafting), Tutor (step-by-step + quizzes), Coding, Companion (reflective)
- **Persona setup**: 6 presets (Nova, Study Buddy, Code Mentor, Calm Companion, Life Coach, Spanish Partner) + editable name/avatar/personality/custom instructions/default mode
- **Image & file upload**: up to 5 files per message (images, PDFs, Word/PowerPoint/Excel/ODF, text & code; max 10 MB each)
- **Voice input & output**: mic speech-to-text, per-reply read-aloud, optional auto-read (browser speech APIs; best in Chrome/Edge)
- **Streaming replies** with Markdown, code blocks, copy buttons
- **Saved chat history** (`data/chats.json`), searchable, exportable as Markdown
- **Personal memory** (`data/memory.json`) — `/remember ...` or the Memory panel
- **Dark/light theme**, model selector

## Commands

| Command | Effect |
|---|---|
| `/mode tutor` | Switch mode (`all`, `assistant`, `tutor`, `code`, `companion`) |
| `/remember your fact` | Add a fact to personal memory |
| `Ctrl/Cmd + K` | New chat |

## Notes

- Binds to `127.0.0.1` only. Local/Ollama mode keeps chats on this machine. Gemini mode sends chat content to Google’s API.
- Gemini key is stored in `.env` (mode `600`) and never exposed to the browser.
- Uploads are stored in `data/uploads/` and removed when a chat is deleted.
- Ollama image understanding depends on the local model; text/code files work in both modes.
