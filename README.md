# Script Automation Studio

A desktop app for creators: write and rephrase scripts, build storyboard and thumbnail prompts, and chat with local or cloud AI models. Open source, no account or sign-in.

By **Muhammad Tehseen Irshad** · [Moni Visual Pro](https://monivisualpro.web.app/)

## Features

- **Studio:** script generation, scenes, YouTube metadata and thumbnail prompts, step by step or on one page.
- **AI Workspace:** chat, projects, folder agent with approval and undo, skills, live file preview.
- **Models:** built-in llama.cpp engine (with vision models), LM Studio, Ollama, Gemini, OpenAI, Claude.
- **Files:** import `.txt`, `.md`, `.pdf` and `.docx`; skills from `.skills`, `.skill`, `.md` or `.zip`.
- **Tools:** saved prompts, memory notes, backup and restore, resource monitor, health check, Ctrl+K menu.
- **Updates:** verified in-app updates for the installed desktop app.

## Getting started

Needs [Node.js](https://nodejs.org) 20 LTS or newer.

```bash
npm install
npm run electron:start     # desktop window
```

For the browser version run `run-app.bat` (Windows) or `./run-app.sh` (Linux, macOS).

On first start choose one AI option: a cloud API key or a local model.

## Local models

1. Open **Settings > AI & Engine** and choose your engine folder (`llama-server` goes in its `bin` folder).
2. Choose your models folder (an LM Studio models folder works). Keep a vision model and its `mmproj` file in the same folder.
3. Start the engine.

**NVIDIA cards (Windows):** install the latest driver, then press **Download NVIDIA environment** in Settings > AI & Engine, or run `setup-nvidia.bat`.

## Build installers

Run each on its own operating system; files appear in `release/`.

```bash
npm run dist:win
npm run dist:mac
npm run dist:linux
```

macOS builds are unsigned.

## Development

```bash
npm run lint    # type check
npm test        # unit tests
npm run build
```

`src/` is the interface, `server/` and `server.ts` the local server, `electron/` the desktop shell, `tests/` and `e2e/` the tests.

## Publishing a release

1. Set `version` in `package.json`, commit, and tag `v<version>`.
2. Build the installers and attach them to a GitHub Release for the tag.
3. Approve the version in the update admin panel. Its software ID must match `SOFTWARE_ID` in `electron/updates.cjs`.

## Privacy and security

- API keys stay on your computer. Never commit `.env`.
- Text is sent to a cloud provider only when you choose a cloud model or a web search tool.
- Backup files are not encrypted.

## License

[MIT](LICENSE). Third-party components and AI models keep their own licenses (llama.cpp: MIT, PDF.js: Apache-2.0, NVIDIA CUDA runtime: NVIDIA's terms).
