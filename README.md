# 🎬 Script Automation Studio
### AI Script Automation, Storyboard Prompts & YouTube Growth Suite

> A desktop production suite for content creators, YouTubers, documentary filmmakers, and educators. Transforms raw ideas, rough notes, or unformatted transcripts into original voiceover scripts, shot-by-shot storyboard prompts, YouTube CTR metadata packages, and thumbnail concepts.

👑 **Created by**: Muhammad Tehseen Irshad  
🏷️ **Brand**: Moni Visual Pro  
💻 **Platforms**: **Desktop Application** for **Windows**, **Linux**, and **macOS** — local disk persistence, Built-In GGUF engine, and zero online accounts required. Run in 1 click via `run-app.bat` (Windows) or `./run-app.sh` (Linux & macOS).  
📄 **License**: [MIT License](./LICENSE.md)

---

## 📑 Table of Contents

0. [Getting Started](#-getting-started)
0. [What's New: update system and imports](#-whats-new-update-system-and-imports)
0. [App updates](#app-updates)
0. [What's New in v1.5.0](#-whats-new-in-v150)
0. [What's New in v1.4.0](#-whats-new-in-v140)
0. [What's New in v1.3.0](#-whats-new-in-v130)
0. [What's New in v1.2.0](#-whats-new-in-v120)
0. [What's New in v1.1.0](#-whats-new-in-v110)
1. [Overview & Why Script Automation Studio?](#1-overview--why-script-automation-studio)
2. [100% Pure Desktop Architecture (Windows, Linux & macOS)](#2-100-pure-desktop-architecture-windows-linux--macos)
3. [Launcher Scripts, Security Model & Multi-Provider LLM](#3-launcher-scripts-security-model--multi-provider-llm)
   - [Security Model for Local Desktop](#security-model-for-local-desktop)
   - [Quick Start: Windows (`run-app.bat` & `build.bat`)](#quick-start-windows-run-appbat--buildbat)
   - [Quick Start: Linux & macOS (`run-app.sh` & `build.sh`)](#quick-start-linux--macos-run-appsh--buildsh)
   - [OS-Specific Notes (Windows, macOS & Linux)](#os-specific-notes-windows-macos--linux)
   - [Multi-Provider LLM Engine & Built-In Local Engine](#multi-provider-llm-engine--built-in-local-engine)
4. [Quick Start: The 4-Step Production Pipeline](#4-quick-start-the-4-step-production-pipeline)
5. [Left Sidebar: Core Script Configuration Engine](#5-left-sidebar-core-script-configuration-engine)
   - [Voice Persona (Speaker)](#voice-persona-speaker)
   - [Domain (50+ SEO Niches)](#domain-50-seo-niches)
   - [Tutorial & Literature Tool (50+ Tones)](#tutorial--literature-tool-50-tones)
   - [Transformation Option (Multi-Language Engine)](#transformation-option-multi-language-engine)
   - [Target Audience (8-Tier Demographic Engine)](#target-audience-8-tier-demographic-engine)
   - [Target Regions / Countries](#target-regions--countries)
   - [Script Length (Word Count vs. Video Duration)](#script-length-word-count-vs-video-duration)
   - [Greeting (Prefix)](#greeting-prefix)
   - [Custom Hook Input & Sectional Structuring](#custom-hook-input--sectional-structuring)
   - [Fast Lite Mode Toggle](#fast-lite-mode-toggle)
6. [Script Workspace: Input Sources & Polished Voiceover](#6-script-workspace-input-sources--polished-voiceover)
   - [Input Source: Topic, Video URL & Files](#input-source-topic-video-url--files)
   - [RAW SOURCE SCRIPT Box & Voice Speech-to-Text](#raw-source-script-box--voice-speech-to-text)
   - [POLISHED V.O. SCRIPT Output Box & Audio TTS Player](#polished-vo-script-output-box--audio-tts-player)
7. [Cinematic Storyboard & Scene Prompt Creator](#7-cinematic-storyboard--scene-prompt-creator)
   - [TRANSCRIPT INPUT & Parameters](#transcript-input--parameters)
   - [Duration-Based Shots Calculator](#duration-based-shots-calculator)
   - [GENERATED SCENE PROMPTS & Storyboard Manager](#generated-scene-prompts--storyboard-manager)
8. [YouTube & Social Media Growth Strategist Suite](#8-youtube--social-media-growth-strategist-suite)
   - [Growth Strategist Sidebar Toggles](#growth-strategist-sidebar-toggles)
   - [Video Transcript Input](#video-transcript-input)
   - [CTR YT & SM Output Breakdown](#ctr-yt--sm-output-breakdown)
9. [Thumbnail Director & Tagline Studio](#9-thumbnail-director--tagline-studio)
   - [Thumbnail Design Sidebar Controls](#thumbnail-design-sidebar-controls)
   - [Thumbnail Transcript Input & Character Photo Upload](#thumbnail-transcript-input--character-photo-upload)
   - [YT Thumbnails Prompt Output (Google Flow, Nano Banana 2 & Flux 1)](#yt-thumbnails-prompt-output-google-flow-nano-banana-2--flux-1)
10. [Top Navigation, Themes & In-App Documentation](#10-top-navigation-themes--in-app-documentation)
11. [Optimal Configuration Presets Reference](#11-optimal-configuration-presets-reference)
12. [Brand, Author & License](#12-brand-author--license)
13. [AI Workspace: chat, folders and the agent](#ai-workspace-chat-folders-and-the-agent-in-one-place)

---

## 🚀 Getting Started

### A. Use the installed app
1. Download the file for your system from the [Releases page](https://github.com/monivisualpro/Script-Automation-Studio/releases) (if no release is listed yet, build it yourself, see B):
   - **Windows:** `...-Setup-<version>-win-x64.exe` (installed, updates itself) or the `Portable` file.
   - **macOS:** the `.dmg` for your chip (`arm64` for Apple Silicon, `x64` for Intel). The build is unsigned, so macOS may ask you to allow it.
   - **Linux:** the `AppImage` (updates itself; make it executable first) or the `.deb`.
2. Open the app. The quick setup guide asks for one AI option: a Gemini, OpenAI or Claude key, or a local model.
3. Add your text: type a topic, paste a script, or import a `.txt`, `.md`, `.pdf` or `.docx` file.
4. Choose voice, niche, tone, language and length, then press **Generate Script**.

### B. Run or build from the source code
1. Install **Node.js 20 LTS or newer**.
2. Open the project folder and run `npm install` (needed again after an update that adds libraries).
3. Start it: `run-app.bat` (Windows) or `./run-app.sh` (Linux and macOS) for the browser version, or `npm run electron:start` for the desktop window.
4. Make installers: `npm run dist:win`, `npm run dist:mac` or `npm run dist:linux`, each on that operating system. The files appear in `release/`. (`build.bat` / `build.sh` only check and build the app; they do not make installers.)

### C. Use a local model (offline)
1. Open **Providers & Local Engine** and choose your **Local Engine Folder** (put `llama-server` in `bin`), then your models folder (an LM Studio models folder works).
2. Pick a model. A vision model's `mmproj` file is not listed separately: it is loaded with its model, and the list shows **vision**. Keep both files in the same folder.
3. Press **Start & Activate Built-In Engine**.

---

## 🆕 What's New: update system and imports

Release numbering restarts at **0.0.0** with the in-app updater; the v1.x notes below describe earlier work.

- **In-app updates** for the installed desktop app (see [App updates](#app-updates)).
- **Import PDF and Word (`.docx`) files**, up to 20 MB, read on your PC. Scanned PDFs still need a Gemini key; old `.doc` files must be saved as `.docx`.
- **Vision models:** `mmproj` files are paired with their model.
- **Skills** can be uploaded as `.skills`, `.skill`, `.md` or `.zip`.

---

## 🆕 What's New in v1.5.0

- **End-to-end check (v1.5.2).** `npm run e2e` runs the real built app in a real browser against a fake AI model (see *Developer checks*). The start-up test now also runs the real server routes with the real prompts against that fake model, which found and fixed a crash when a caller left out `voicePersona`. `.gitignore` covers `node_modules`, Playwright downloads and reports, and your own history and skills data.
- **Cleaner code (v1.5.1).** `App.tsx` shrank from about 5,600 to 3,700 lines: the Shots Calculator and eleven setting cards (voice, niche, tone, language, audience, regions, script length, greeting, custom hook, thumbnail director, YouTube strategist) now live in their own files, and the option lists moved to `src/lib/studioData.ts`. Nothing changes on screen.
- **History.** Every finished script and storyboard is saved automatically. Open the **History** button in the top bar to search, **Open** (it comes back into the Studio exactly as it was), **Duplicate**, **Rename**, **Delete** or **Clear all**. Items live in the `history` folder inside your Local Engine Folder (up to 200 items, 4 MB each) and never leave your PC.
- **API keys are protected.** In the desktop app keys are encrypted with the operating system keychain; when you run the app in a browser on Windows they are encrypted with Windows DPAPI (tied to your Windows account). The API key window shows the status and a **Protect saved keys now** button for keys you saved earlier. On other systems keys stay in the owner-only `.env` file and the window says so. A protected key cannot be read on another PC or by another Windows user: enter it again there. `SECURE_KEYS=off` switches this off.
- **Quick setup wizard.** On first start (nothing configured) a short guide helps you pick Gemini, OpenAI/Claude or a local model, opens the right key page, tests the key and shows what to try next. It can be skipped and reopened from *Configure AI Provider*.
- **Code health.** The scene card moved out of `App.tsx` into its own component, the compiler now flags unused variables and switch fall-through (`noUnusedLocals`, `noFallthroughCasesInSwitch`), and all dialogs use the same Night/Day surface colours.

---

## 🆕 What's New in v1.4.0

- **Skills Library.** A new **skills** folder (inside your Local Engine Folder) holds Claude-style skills. Open *Skills & Agents -> Skills Library* to upload a `.zip`, a skill folder or a `SKILL.md`, switch skills On/Off and delete them. The AI is told which skills are on and loads the full instructions only when your request matches, in Chat and in the Agent Workbench (new `read_skill` tool). See the Skills guide below.
- **Local engine memory check.** Pick a model and the app shows an estimate (model + context + buffers) against the free memory of your NVIDIA card, with a clear Fits / Tight / Too big verdict and a one-click **Use context N** suggestion. NVIDIA users also get a tip for the faster CUDA build of llama.cpp.
- **Long scripts are written part by part.** Targets above about 1,800 words are written in parts of about 900 words (outline first, each part sees the end of the previous one). Parts that come back too short or repeated are retried. The status line shows *Writing part X of N*.
- **Better storyboards.** One short *visual bible* keeps characters, setting and colours the same in every scene; repeated scenes are detected and rewritten; scenes are matched by number so a skipped scene can no longer shift the others. New **.CSV / .JSON / .SRT** export (timing from the Shots Calculator), a **Retry N failed** button, and **Ctrl+Enter** to generate in the script and transcript boxes.
- **Optional password for network use.** If you run the app with `HOST=0.0.0.0`, set `APP_ACCESS_PASSWORD` in `.env`; the browser then asks for a login (any user name + that password). Nothing changes on the normal local setup.
- **Safer releases.** A start-up smoke test runs the real server (with a stand-in for Express) so a crash on launch is caught before you see it, GitHub runs the type check, tests and build on every push, and `scripts/fake-llm.mjs` lets you test the app without a GPU or a real model.

---

## 🆕 What's New in v1.3.0

- **Security hardening.** The desktop window now checks the *parsed* address before opening or navigating to a link, so an address such as `http://localhost:3000@evil.com` can no longer be treated as the app itself. The Content-Security-Policy is stricter (no `unsafe-eval` in the production build, no external image hosts, `frame-ancestors 'self'`, `object-src 'none'`, `base-uri` and `form-action` locked to the app). Unknown `/api/...` paths now answer with a JSON error instead of the app page. If you start the server on a network address (`HOST=0.0.0.0`) a clear security warning is printed.
- **Cleaner, more honest code.** Removed unused code: the unused encryption module (API keys are stored in your local `.env`, owner-only, they were never encrypted by it), a dead Gemini retry wrapper, do-nothing rate-limit hooks, unused Image Studio leftovers, unused state and imports. The **Fast Lite Mode** switch (it did nothing) now works: it returns plain spoken voiceover text with no B-roll or visual notes.
- **Better colours and usability.** Clearer layered surfaces in Night and Day mode, faint borders so cards, inputs and selected states are visible again in Night mode, visible keyboard focus rings, hover effects that follow the app's Night/Day switch (not the Windows setting), native menus and scrollbars that match the theme, and reduced motion for people who turn animations off. Text contrast is checked by an automated test.

---

## 🆕 What's New in v1.2.0

- **Local Engine Folder.** *Providers & Local Engine* now has one **Local Engine Folder (bin + models)** setting. Press **Browse...** (or paste a path), choose any folder, even on another drive, and the app creates `bin` and `models` inside it. Put `llama-server` in `bin` and your `.gguf` files in `models`. **Reset Default** returns to the project's `local-engine` folder. The *Models Folder* still has its own Browse button if you keep models elsewhere.
- **Word-by-word typing.** The *Script Automation* output and the *Scene Prompts* storyboard no longer show a progress bar in the middle of the box. Text now appears word by word while it is being written, like Claude or ChatGPT. Scenes appear one after another with a small "Writing scene X of Y" line.
- **Scene calculation fixed.** Scenes used to be requested in one huge answer, so long videos came back with missing, cut-off or empty scenes. The transcript is now split into exactly the number of scenes you set, written in small batches, checked, and any missing scene is retried. If a scene still fails you see it marked, with a **Regen** button. *Regen* now writes the scene for its own part of the story. The **SCENES** box can be cleared and retyped, the Shots Calculator no longer jumps to 500 while you type, and it warns above 500 shots.
- **Exact YouTube chapters.** Chapter times in the YouTube CTR tab are calculated from your video length (first chapter 0:00, increasing, inside the video) instead of being guessed by the model.
- **Gemini keys come from Google AI Studio.** The Gemini key button now opens <https://aistudio.google.com/api-keys> (no Google Cloud project needed) and error messages point there.
- Guides, tutorials, the controls reference and the in-app Tutorial window were updated for v1.2.0.

---

## 🆕 What's New in v1.1.0

- **Bigger local models now load reliably.** The built-in engine used to give up after a fixed 90 seconds, which is too short for a 14B model (about 9 GB), and it left a half-loaded `llama-server` running in the background. The load timeout now scales with the model size (4-15 minutes) and a stalled engine is stopped. If the GPU runs out of memory, the engine retries on its own with a smaller context (4096) and then with fewer layers on the GPU. It also runs a single slot (`-np 1`), which saves VRAM. **Qwen 2.5 14B Instruct (Q4_K_M)** was added to the one-click model list.
- **No more repeated paragraphs in the voice-over script.** Local models received no repeat penalty and no output limit, so the "match the word count" pass made them loop. Generation now sends repeat penalties and a token limit that fits your word target, the prompts forbid repetition, and a clean-up step removes repeated paragraphs, sentences and empty section headings. If a model cannot reach the word count without repeating, the script is slightly shorter instead of padded.
- **AI Workspace Agent mode is self-working.** The agent now follows a work loop (understand, plan, act, verify, finish). If it stops after saying what it will do, after a failed tool, or because its reply was cut off, the app tells it to keep going automatically (up to 4 times per task). It is warned when it repeats the same failing call, the step limit is 40, and local models get a larger output budget so file writes are not cut in half. **Auto-apply file edits is now on by default**; shell commands still always ask for approval, and every change can be undone.
- **Removed:** the *Image Generation Studio Engine* model setting (and the "Flow Image Studio" / image-studio button that older guides described). The external **Google Flow** link in the Thumbnail Director is still there.
- **Removed:** the "Saved on PC Disk / Saved in Browser" tag in the AI Workspace sidebar. Chats are still saved exactly as before.
- Guides, tutorials, the controls reference and the in-app Tutorial window were updated for this version.

---

## 1. Overview & Why Script Automation Studio?

**Script Automation Studio** is designed and architected by **Muhammad Tehseen Irshad** under the **Moni Visual Pro** brand. 

Content creators face three major bottlenecks:
1. **Scriptwriter's Block & Plagiarism Risks**: Rewriting existing articles or transcripts manually takes hours, and generic AI often produces robotic, copyrighted, or hallucinated output.
2. **Visual Storyboard Formatting**: Translating a 10-minute script into 40+ specific B-roll prompts for Runway, Kling, Midjourney, or Flux requires meticulous framing, lighting, and camera angle notation.
3. **Packaging & Algorithm Discoverability**: High-retention hooks, 10 high-CTR title variations, SEO descriptions, timestamped chapters, and click-worthy thumbnail concepts are often treated as an afterthought.

**Script Automation Studio** solves all three in a single, fluid workspace. From an initial raw idea or video link, creators can generate:
- 100% plagiarism-free voiceover scripts in 40+ languages and dialects (including Urdu Nastaliq, Roman Urdu, and polished English).
- Exact shot-by-shot cinematic storyboard prompts with an automated B-roll duration calculator.
- Complete YouTube & TikTok CTR metadata packages (titles, descriptions, timestamps, tags, hashtags).
- Precision thumbnail prompts for Google Flow, Nano Banana 2, and Flux 1 (including ComfyUI node fields and negative prompts).

---

## 2. 100% Pure Desktop Architecture (Windows, Linux & macOS)

**Script Automation Studio** runs 100% locally on your computer with **no online database, no sign-in walls, no message caps, and no cloud hosting required**:
- **Local Workspace Persistence**: Unlimited chats, projects, direct image attachments, and installed skills/agents are saved directly to your disk in `local-engine/chat-workspace.json`.
- **Offline Built-In AI + Optional Cloud Keys**: Run local GGUF models completely offline using the Built-In `llama.cpp` Engine, connect LM Studio / Ollama, or optionally plug in your own Gemini, OpenAI, or Claude API key saved privately in `.env`.
- **Cross-Platform Support**: Built natively for **Windows 10/11**, **Linux** (Ubuntu, Debian, Fedora, Arch), and **macOS** (Apple Silicon & Intel).

---

## 3. Launcher Scripts, Security Model & Multi-Provider LLM

No external database, cloud login, or online configuration is required. Everything runs directly on your desktop against your local `.env` and `.studio-data/` directory.

### Security Model for Local Desktop
The provided launcher scripts (`run-app.bat` / `run-app.sh`) and build scripts (`build.bat` / `build.sh`) enforce strict security defaults:
- **Zero-Secret Repository**: `.gitignore` ignores all `.env*` files (except `.env.example`), `local-engine/`, and `.studio-data/`, ensuring your personal API keys and local workspace never leak into Git.
- **API keys stay on your PC**: they are only sent to the AI provider you chose. They are saved in your local `.env` file, encrypted with the OS keychain (desktop app) or Windows DPAPI (browser on Windows) when available; on other systems the `.env` file is plain text readable only by you, so protect your user account and never share it. See *History, key protection and quick setup*.
- **Local-only server**: the server listens on `127.0.0.1` and rejects requests whose Host or Origin is not your own machine, which blocks other websites from calling the app.
- **Owner-Only File Permissions (Linux/macOS)**: `run-app.sh` enforces `chmod 600 .env` so only your local user account can read your API keys.
- **Pre-Flight Safety Checks**: Scripts check that Node.js is present (use **v20 or newer**), block unsafe working-directory edge cases, and check whether port `3000` is already in use before starting the server.

---

### Quick Start: Windows (`run-app.bat` & `build.bat`)

1. Install **Node.js 20 LTS or newer** from [https://nodejs.org/](https://nodejs.org/) (check *"Automatically install PATH"* during setup).
2. Clone or download this repository and open the folder.
3. **Run in 1 Click**: Double-click **`run-app.bat`** (or run from PowerShell / Command Prompt):
   ```bat
   :: Start local development server (installs dependencies & generates .env on first run)
   run-app.bat

   :: Start and automatically open http://localhost:3000 in your browser
   run-app.bat --open

   :: Build & launch optimized production server (dist\server.cjs)
   run-app.bat --prod
   ```
4. **Standalone Build Only**: Run **`build.bat`** to verify TypeScript and create the production bundle inside `.\dist`:
   ```bat
   build.bat
   :: Optional: clean reinstall node_modules first
   build.bat --reinstall
   ```

---

### Quick Start: Linux & macOS (`run-app.sh` & `build.sh`)

1. Open your Terminal inside the cloned repository folder and make the scripts executable once:
   ```bash
   chmod +x run-app.sh build.sh
   ```
2. Launch the studio:
   ```bash
   # Start local development server (bootstraps .env & installs dependencies on first run)
   ./run-app.sh

   # Start and automatically open http://localhost:3000 in your default browser
   ./run-app.sh --open

   # Build (if needed) & run optimized production server (NODE_ENV=production)
   ./run-app.sh --prod
   ```
3. **Standalone Build Only**: Run **`./build.sh`** to run TypeScript checks (`npm run lint`) and output the production bundle (`dist/server.cjs` + `dist/index.html`):
   ```bash
   ./build.sh
   # Optional: clean reinstall dependencies before building
   ./build.sh --reinstall
   ```

---

### OS-Specific Notes (Windows, macOS & Linux)

#### 🪟 Windows 10 / 11
- **Windows SmartScreen**: If Windows shows *"Windows protected your PC"* when double-clicking `run-app.bat` from a `.zip` download, click **More info** ➔ **Run anyway** (the `.bat` file is plain-text and fully inspectable).
- **Windows Defender Firewall**: On first launch, Windows may ask to allow Node.js on private networks — click **Allow access** (or leave only *Private networks* checked).
- **Localhost IPv6 Latency with Ollama / LM Studio**: On Windows, `localhost` sometimes resolves to `::1` before `127.0.0.1`. Use **`http://127.0.0.1:1234/v1`** (LM Studio) or **`http://127.0.0.1:11434/v1`** (Ollama) in `.env` or Settings for instant connection.
- **Line Endings in Git**: If using Git Bash on Windows, keep `.sh` scripts with LF endings if you plan to run them inside WSL2.

#### 🍎 macOS (Apple Silicon M1–M4 & Intel)
- **Installing Node.js**: Install via Homebrew (`brew install node`) or the official macOS `.pkg` installer from [https://nodejs.org/](https://nodejs.org/). Verify with `node -v` (use v20 LTS or newer).
- **Executable Permission**: If downloaded as a `.zip` from GitHub, macOS strips `+x` permissions; run `chmod +x run-app.sh build.sh` once in Terminal.
- **Microphone Dictation**: macOS requires granting Terminal / Chrome / Safari **Microphone permission** under *System Settings ➔ Privacy & Security ➔ Microphone* to use voice dictation.
- **Ollama / LM Studio on Apple Silicon**: Unified memory on M-series Macs lets you run quantized 7B–32B models offline smoothly via `http://127.0.0.1:11434/v1` (Ollama) or `http://127.0.0.1:1234/v1` (LM Studio).

#### 🐧 Linux (Ubuntu, Debian, Fedora, Arch)
- **Avoid `sudo`**: Never run `./run-app.sh`, `./build.sh`, or `npm install` with `sudo` — doing so creates root-owned files in `node_modules` and `.env`. Install Node.js 20 LTS cleanly via [`nvm`](https://github.com/nvm-sh/nvm) or NodeSource/distro packages.
  - *Ubuntu / Debian example*:
    ```bash
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
    ```
  - *Fedora*: `sudo dnf install -y nodejs`
  - *Arch*: `sudo pacman -S nodejs npm`
- **Executable Bit**: Run `chmod +x run-app.sh build.sh` before running `./run-app.sh`.
- **Headless / SSH Servers**: Avoid passing `--open` over SSH without X11/Wayland; open `http://<server-ip>:3000` in your workstation browser or tunnel port `3000` via SSH (`ssh -L 3000:127.0.0.1:3000 user@host`).
- **Ollama on Linux**: Make sure the systemd service is active (`sudo systemctl status ollama`) and point `LOCAL_LLM_URL` to `http://127.0.0.1:11434/v1`.

---

### Multi-Provider LLM Engine & Built-In Local Engine
- **Optional Cloud Providers**: Use your own **Google Gemini**, **OpenAI**, or **Anthropic Claude** API keys saved privately in your local `.env`.
- **100% Offline Desktop Options** in **Providers & Local Engine**:
  1. **Built-In Engine (`local-engine/` — Recommended, Zero External Apps Needed)**:
     - **Step 1 (`bin/` inside your Local Engine Folder, default `local-engine/bin/`)**: Download **`llama-b12202-bin-win-vulkan-x64.zip`** (Windows Vulkan GPU + CPU) or your macOS/Linux release from [llama.cpp Releases](https://github.com/ggml-org/llama.cpp/releases) and extract its files inside **`local-engine/bin/`** (`llama-server.exe` or `llama-server`).
     - **Step 2 (`models/` inside your Local Engine Folder, default `local-engine/models/`)**: Download any **Qwen `.gguf`** model (e.g., `Qwen2.5-7B-Instruct-Q4_K_M.gguf` or `Qwen3-8B-Q4_K_M.gguf`) with 1 click inside **Providers & Local Engine** (or copy `.gguf` files manually into **`local-engine/models/`**).
     - **Step 3 (GPU / CPU Mode)**: Choose **GPU + CPU (Vulkan Offload)** or **CPU Only Mode** and click **Start & Activate Built-In Engine** (`http://127.0.0.1:1279/v1`).
  2. **External Local Server (LM Studio / Ollama / Bionic LLM Studio)**:
     - Set `LOCAL_LLM_URL=http://127.0.0.1:1234/v1` (LM Studio) or `http://127.0.0.1:11434/v1` (Ollama) and `LOCAL_LLM_MODEL=your-model-name`.
     - Cost: **$0.00** forever, 100% private & offline.

#### Running a 14B model (for example Qwen 2.5 14B) on a 16 GB GPU
1. Choose **Qwen 2.5 14B Instruct (Q4_K_M)** in **Providers & Local Engine** (about 9 GB) or copy your own `.gguf` into `local-engine/models/`.
2. Use **GPU + CPU (Vulkan Offload)**, `-ngl 99`, and **Context Size 8192** (use 4096 if other programs are using the GPU). Close games, browsers with hardware acceleration and other AI apps first.
3. The first load takes a few minutes because the file is read from disk. The progress bar and **Engine Log** show what is happening; the app waits up to 4-15 minutes depending on the file size.
4. If the GPU runs out of memory, the app retries by itself (context 4096, then about 65% of the layers on the GPU). Watch the log for `Retrying with -ngl ...`.
5. If it still fails, copy the last lines of the Engine Log, switch to **CPU Only (-ngl 0)** to confirm the model file is fine, or pick a smaller quant / model. Update the Vulkan GPU driver if Vulkan errors appear.

> **Custom Port**: If port `3000` is already busy on your machine, set `PORT=3001` (or any free port) inside `.env` and re-run `run-app.bat` / `./run-app.sh`.

---

## 4. Quick Start: The 4-Step Production Pipeline

```
[1. Input Source]           [2. Core Settings]           [3. Generation]               [4. Publishing Suite]
• Raw Text / Outlines  ──>  • 50+ SEO Domains      ──>   • Polished Voiceover Script   ──>  • 10 High-CTR Titles
• Topic Generator           • 50+ Narrative Tones        • Plagiarism-Free (100%)           • SEO Description & Tags
• Video URL / PDF File      • 8 Demographic Tiers        • Multi-Language Translation       • Timestamps & Chapters
• Speech-to-Text Mic        • Target Countries           • Cinematic Storyboard Shots       • Thumbnail AI Prompts
```

1. **Input Your Content**: Type a topic, paste a video URL, drag-and-drop a file, or speak into the Speech-to-Text microphone.
2. **Configure Your Strategy**: Set your niche domain, tone, demographic audience, and target duration/word count.
3. **Generate Voiceover**: Click **GENERATE SCRIPT**. Preview delivery with the built-in **Listen AI (TTS)** voice player.
4. **Deploy Media & Metadata**: Send your script directly into the **Storyboard Creator** for camera prompts, the **Growth Strategist** for titles/tags, and the **Thumbnail Director** for visual concepts.

---

## 5. Left Sidebar: Core Script Configuration Engine

The left sidebar gives you precision control over how the AI writes, formats, and sounds. Every setting directly impacts audience retention and search engine performance.

---

### Voice Persona (Speaker)
- **What It Does**: Switches between **FEMALE** and **MALE** speaker personas for voiceover synthesis and text phrasing.
- **Available Options**: `FEMALE` | `MALE`
- **Why You Need to Adjust This**:
  - **Female Persona**: Optimized for emotional storytelling, healthcare, beauty, self-care, mindfulness, lifestyle vlogs, educational explainers, and welcoming customer tutorials.
  - **Male Persona**: Engineered for deep authoritative documentaries, investigative crime, historical retrospectives, automotive, finance/crypto, sports commentary, and high-energy trailers.
  - *Algorithmic Impact*: Aligning vocal cadence and pronoun usage with your channel's established host voice builds strong brand consistency and subscriber trust.

---

### Domain (50+ SEO Niches)
- **What It Does**: Selects from over 50 specialized industry niches to inject authentic vocabulary, technical terms, and search-optimized keyword clusters.
- **Searchable Dropdown**: Features real-time search filtering.
- **Categories Include**:
  - *Artificial Intelligence (AI)*, *Cybersecurity & Ethical Hacking*, *Computer Science*, *Data Science & Big Data*, *Cloud Computing & DevOps*, *Software Engineering & Coding*, *Web Development & SaaS*.
  - *Finance, Crypto & Investing*, *Digital Marketing & SEO*, *E-Commerce & Dropshipping*, *Real Estate & Property Investment*.
  - *Medical, Health & Biotech*, *Neuroscience & Psychology*, *Fitness, Bodybuilding & Wellness*.
  - *Islamic Studies & Spiritual Reminders*, *Motivation & High Performance*, *Life Coaching & Personal Growth*.
  - *History & Archaeology*, *Geopolitics & World History*, *Documentary Filmmaking*, *Film & Cinema Studies*.
  - *Astronomy & Astrophysics*, *Science & Space Exploration*, *Quantum Physics & Computing*, *Nuclear Energy & Physics*.
  - *Civil Engineering*, *Mechanical & Robotics Engineering*, *Electrical Engineering*, *3D Modeling & CAD Design*, *CGI & VFX Production*, *Animation & Motion Graphics*.
  - *Gaming & Esports*, *Food & Culinary Arts*, *Food Vlogging & Street Food*, *Travel, Adventure & Culture*, *Fashion & Luxury Lifestyle*.
- **Why You Need to Adjust This**:
  - Generic AI sounds robotic. Selecting **Medical, Health & Biotech** instructs the model to use clinical terminology and balanced disclaimers. Selecting **Finance & Crypto** ensures accurate trading terms and risk management context. Selecting **Islamic Studies** embeds dignified phrasing, Quranic references, and proper greetings.
  - Elevates organic YouTube search discoverability by embedding high-intent niche keywords throughout the script.

---

### Tutorial & Literature Tool (50+ Tones)
- **What It Does**: Calibrates the emotional frequency, rhythm, and literary style of the narration.
- **Searchable Dropdown**: Filter instantly by typing keywords like *Hype*, *Storyteller*, *Analytical*, *Poetic*, or *Conversational*.
- **Tones Include**:
  - *Fast Paced Explainer (YouTube/FB)* — snappy, zero-fluff, dynamic transitions for Shorts and Reels.
  - *Dramatic Narrative (Hyped)* — suspense-building, cinematic pauses for true crime and historical events.
  - *Warm Friendly Conversational* — relatable, cozy companion tone for vlogs and lifestyle reviews.
  - *Academic & Research Expert* — rigorous, thesis-driven, evidence-backed educational essays.
  - *Comedy & Sarcastic Commentary* — witty, observational humor for pop-culture and gaming critiques.
  - *Poetic Relatable (Shayari Vibe)* — lyrical, rhythmic Urdu/Hindi cadence with deep emotional resonance.
  - *Luxury & Premium Elegance* — sophisticated, understated vocabulary for luxury real estate, fashion, and supercars.
  - *Scientific Skeptic & Mythbuster* — analytical debunking structure with logical proof points.
  - *Islamic / Religious Tone* — humble, respectful, spiritually uplifting reflection.
  - *Soft Whisper / ASMR Relaxation* — gentle pacing and soothing phonetic delivery.
- **Why You Need to Adjust This**:
  - Viewer drop-off occurs when the emotional tone mismatches the video topic. A high-energy workout video needs *High Energy Motivational Masterclass*, while a bedtime meditation requires *Bedtime Storyteller*.

---

### Transformation Option (Multi-Language Engine)
- **What It Does**: Selects the target language and script writing system for the polished output.
- **Available Languages (40+ Systems)**:
  - 🇵🇰 **اردو تحریر (Nastaliq Script)**: Authentic right-to-left Urdu typography.
  - 🇵🇰 **Urdu Roman (Latin Alphabet)**: English letters phonetically spelling spoken Urdu/Hindi.
  - 🇬🇧 **English (Polished/Fluent)**: Grammatically impeccable international English.
  - 🇮🇳 **Hindi Script (Urdu Wording & Accent)**: Devanagari alphabet preserving authentic spoken Hindustani cadence.
  - 🇪🇸 Spanish, 🇫🇷 French, 🇩🇪 German, 🇸🇦 Arabic, 🇧🇩 Bengali, 🇧🇷 Portuguese, 🇷🇺 Russian, 🇯🇵 Japanese, 🇨🇳 Chinese Simplified, 🇹🇼 Chinese Traditional, 🇮🇩 Indonesian, 🇹🇷 Turkish, 🇮🇹 Italian, 🇰🇷 Korean, 🇮🇷 Persian / Farsi, 🇦🇫 Pashto, 🇵🇰 Sindhi, 🇮🇳 Punjabi, 🇻🇳 Vietnamese, 🇹🇭 Thai, 🇵🇭 Tagalog, and more.
- **Why You Need to Adjust This**:
  - **Urdu Roman** is the highest-converting script format for South Asian creators on YouTube Shorts, TikTok, and Instagram Reels because teleprompters and voiceover artists can read it effortlessly.
  - **Nastaliq Urdu** serves traditional broadcast, Islamic reminders, and formal publications.
  - **English Polished** unlocks international CPMs in Tier-1 countries (US, UK, Canada, Australia).

---

### Target Audience (8-Tier Demographic Engine)
- **What It Does**: Adapts sentence complexity, vocabulary, pace, cultural honorifics, and relatable analogies to a specific age demographic.
- **Demographic Tiers**:
  1. `All Ages · Universal Audience`: Balanced, clear, inclusive, and universally relatable phrasing.
  2. `Children / Kids (Up to 10 Years)`: Playful, wonder-filled, simple vocabulary, lively expressive cues.
  3. `Teenagers & Youth (Up to 20 Years)`: Fast-paced, high-retention hooks, dynamic rhythm, modern analogies.
  4. `Young Adults (Up to 30 Years)`: Ambitious, actionable, career/lifestyle growth perspective.
  5. `Adults & Professionals (Up to 40 Years)`: Analytical, articulate, practical, evidence-backed high-value prose.
  6. `Men & Mature Adults (Up to 50 Years)`: Seasoned, authoritative, pragmatic, leadership-focused delivery.
  7. `Senior Men & Veterans (Up to 60 Years)`: Dignified, composed, classic vocabulary, respectful honorifics.
  8. `Old / Elders & Seniors (Up to 80 Years)`: Highly respectful, calm, soothing, unhurried, crystal-clear wording.
- **Why You Need to Adjust This**:
  - A script designed for teenagers will bore senior professionals if filled with slang, while a children's video will fail if loaded with academic jargon. Matching demographic tiers guarantees viewers feel spoken to directly.

---

### Target Regions / Countries
- **What It Does**: Customizes regional slang, localized currencies, geographic metaphors, and cultural touchpoints.
- **Supported Regions**: Pakistan, India, Bangladesh, Saudi Arabia, UAE, United Kingdom, United States, Canada, Australia, Germany, France, Japan, Turkey, and 25+ more.
- **Why You Need to Adjust This**:
  - A finance video targeted to Pakistan will reference PKR, State Bank of Pakistan, and local inflation indices. The same script targeted to the United States will reference USD, the Federal Reserve, and 401(k) accounts. Selecting your target country ensures instant local relevance.

---

### Script Length (Word Count vs. Video Duration)
- **What It Does**: Sets your precise script output volume using two intuitive calculation modes.
  - **By Word Count**: Manual slider or number input (0 to 20,000 words) with one-click presets: `300 words`, `1500 words`, `10,000 words`, and `20,000 words`.
  - **By Video Duration**: Enter desired target video minutes (e.g., 15 minutes). The engine automatically calculates the target volume using standard spoken voiceover pacing (~145 words per minute).
- **Why You Need to Adjust This**:
  - **60-Second Shorts / Reels**: Keep word count strictly between **120 and 150 words** so the voiceover never rushes.
  - **10-Minute YouTube Explainer**: Set between **1,400 and 1,600 words** to comfortably hit mid-roll ad thresholds without stretching thin.

---

### Greeting (Prefix)
- **What It Does**: Customizes the opening line of your video script.
- **Presets**: `Asslamoalaikum` (Default for Islamic & South Asian channels), `Adaab`, `Namaste`, `Greetings`, `Welcome`, `None`, plus a custom text input field.
- **Why You Need to Adjust This**:
  - Your opening 3 seconds establish community rapport. Islamic channels maintain tradition with *Asslamoalaikum*, corporate presenters use *Welcome*, and fast-paced faceless channels select *None* to jump straight into the hook.

---

### Custom Hook Input & Sectional Structuring
- **What It Does**:
  - **Custom Hook Input Box**: Enter your own custom opening question or curiosity gap (e.g., *"Kya aap jante hain?"*, *"What if everything you knew about AI was wrong?"*).
  - **Include Hooks, Body & Conclusion Toggle**: Forces the generator to structure the output into a proven 3-act retention framework:
    1. **Curiosity Hook (0–5s)**: Stops the scroll and introduces an irresistible mystery.
    2. **Core Body**: High-value narrative points with natural conversational momentum.
    3. **Call-To-Action (CTA)**: Frictionless conclusion directing viewers to subscribe, like, or comment.
- **Why You Need to Adjust This**:
  - 70% of viewers abandon online videos within the first 10 seconds if there is no strong hook. Enabling this structure guarantees maximum audience retention curves on YouTube and TikTok analytics.

---

### Fast Lite Mode Toggle
- **What It Does**: Strips out visual bracketed cues (such as `[B-Roll: Close up shot of engine]`) and generates pure, unformatted voiceover text at maximum speed.
- **Why You Need to Adjust This**:
  - Toggle **ON** when you already have your video footage and only need a clean voiceover script for audio recording or AI speech synthesis.
  - Toggle **OFF** when you need full directorial guidance with camera shot suggestions embedded between narration lines.

---

## 6. Script Workspace: Input Sources & Polished Voiceover

The main upper workspace features a side-by-side editing interface designed for speed, revision, and audio preview.

---

### Input Source: Topic, Video URL & Files
Above the script boxes, the **Input Source** switcher lets you import content four different ways:
1. **● Topic**: Type any topic title (e.g., *"How Black Holes Bend Space-Time"*), specify your word count limit, and click **GENERATE DRAFT**. The engine researches and creates a comprehensive first draft from scratch.
2. **● Video URL**: Paste any YouTube, Facebook, TikTok, or Instagram video link and click **GET YOUTUBE TRANSCRIPT** to automatically extract and format the underlying video dialogue.
3. **● Files**: Drag and drop `.txt`, `.md`, `.pdf` or `.docx` documents (research papers, scripts, ebook chapters) to load them directly into the workspace.
4. **Insert Sample Script Button**: Instantly loads a production-grade sample script to test different transformation modes and tones.

---

### RAW SOURCE SCRIPT Box & Voice Speech-to-Text
- **Textarea Area**: Paste your rough outlines, bullet points, article snippets, or messy notes.
- **Real-Time Character Counter**: Displays live character volume in the top-right header badge.
- **🎙️ Speech-to-Text Mic (Gemini Voice Scriptwriter)**: Click the microphone icon to dictate ideas verbally. A live animated waveform displays while the AI transcribes your voice in real-time. Click **Finish & Save Script** when done.
- **🗑️ Clear Button**: Empties the box with one click to begin a fresh project.
- **Why You Need This**:
  - You do not need to write polished sentences in the Raw box. The engine takes fragmented thoughts and transforms them into cohesive, professional prose.

---

### POLISHED V.O. SCRIPT Output Box & Audio TTS Player

> **No repeated text (v1.1.0):** generated scripts are checked for repeated paragraphs, sentences and empty headings before they are shown. For long scripts on small local models, prefer a 7B-14B model; if the model cannot reach the exact word count without repeating itself, you get a slightly shorter, clean script instead of a padded one.
- **Output Screen**: Displays the fully transformed, plagiarism-free script formatted with headings, paragraph breaks, and visual cues.
- **100% Plagiarism-Free Badge**: Real-time verification badge confirming zero duplicate phrasing.
- **🎙️ Voice Speaker Dropdown**: Filter and select available speech synthesis voices installed in your browser.
- **🔊 LISTEN AI (TTS Player)**: Synthesizes your script into natural spoken audio directly inside the app, letting you hear the cadence before recording.
- **➕ INSERT Button**: Transfers the polished script down into the **Transcript Input** of the Scene Splitter or Growth Strategist with one click.
- **📋 COPY TXT Button**: Copies the entire script to your clipboard.
- **💾 DOWNLOAD Button**: Saves the script as a formatted `.txt` file onto your device.

---

## 7. Cinematic Storyboard & Scene Prompt Creator

Located directly below the script workspace, this studio divides long scripts into timestamped, camera-ready scenes for video editors and AI video/image generators (Midjourney, Runway, Kling, Pika, Flux).

---

### TRANSCRIPT INPUT & Parameters
- **Paste Box**: Paste your voiceover script or click **INSERT** to pull it down from the polished script box above.
- **CATEGORY Dropdown**: Synced with your 50+ SEO domains to ensure scene visuals match your exact topic aesthetic.
- **SCENES Input (1 to 100)**: Specify how many individual scene shots you want the video divided into.
- **FORMAT Dropdown**:
  - `16:9 (Horizontal)`: YouTube and cinematic widescreen.
  - `9:16 (Vertical)`: TikTok, YouTube Shorts, Instagram Reels.
  - `1:1 (Square)`: Social media carousels and album covers.
  - `None`: Unrestricted framing.
- **PROMPT LINES Depth**: Set the descriptive depth of each scene prompt (between 3 and 50 lines; default is **15 lines** of cinematic lighting, camera angle, actor emotion, and environment instructions).
- **🎙️ Voice Explainer Mic**: Dictate custom scene directions verbally.

---

### Duration-Based Shots Calculator
- **How to Open**: Click the **Calculator icon** next to the Scenes count input.
- **Inputs**:
  - `VIDEO MINS`: Video length in minutes (e.g., 10 minutes).
  - `VIDEO SECS`: Remaining seconds (e.g., 30 seconds).
  - `SHOT TIME (SEC)`: Average duration of each B-roll shot on screen (e.g., 6 seconds per cut for fast-paced videos, 10 seconds for calm explainers).
- **Automated Output**:
  - Calculates the exact **Total Shots Required** and automatically sets the **SCENES** input count to match your timeline.

---

### GENERATED SCENE PROMPTS & Storyboard Manager
- **GENERATE SCENE PROMPTS Button**: Triggers the AI director to build your storyboard.
- **Individual Scene Cards**:
  - **Line Count Badge**: Shows exact prompt depth (e.g., *15 Lines*).
  - **Copy Button**: Copies that single scene's prompt.
  - **.TXT Button**: Downloads an individual scene prompt file.
  - **Regen Button**: Regenerates that specific scene while keeping the rest of your storyboard intact.
  - **Editable Textbox**: Tweak prompt wording directly on the card.
- **Batch Actions**:
  - **COPY ALL**: Copies all numbered scenes to clipboard.
  - **.TXT Download**: Exports complete storyboard as a plain-text production sheet.
  - **.DOCX Download**: Exports formatted Word document ready for client or team review.
  - **CLEAR**: Resets storyboard workspace.

---

## 8. YouTube & Social Media Growth Strategist Suite

Faceless and automated channels require comprehensive metadata to trigger YouTube's recommendation algorithm. This suite turns your script into a complete CTR package.

---

### Growth Strategist Sidebar Toggles
Control which metadata components get generated with dedicated switches:
- **Title Option**: Generates **10 High-CTR Title Variations** in English, Urdu, and Hindi.
- **SEO Description**: Writes a 3-paragraph search-optimized summary with keywords naturally embedded.
- **Chronological Timestamps**: Generates YouTube video chapters with timestamps (e.g., `00:00 - Introduction`). Includes a **Time Estimator (Duration)** input box (e.g., `10:00` or `15:30`) to calculate realistic chapter intervals.
- **Hashtags**: Generates **15 Viral Hashtags** tailored to trending search categories.
- **SEO Keywords Tags**: Generates **15 Comma-Separated Video Tags** ready to paste into YouTube Studio's tag box.

---

### Video Transcript Input
- Paste your completed script or click **INSERT POLISHED VO**.
- Features an **Import File** button for `.txt`, `.md`, `.pdf` and `.docx` transcripts and a **Speech-to-Text Mic**.

---

### CTR YT & SM Output Breakdown
- **GEN CTR Button**: Generates the complete metadata package.
- **Individual "Copy Key" & "Regenerate" Buttons**: Each metadata card (Titles, Description, Timestamps, Hashtags, Tags) has its own independent regenerate button so you can refresh titles without losing your description.
- **COPY ALL & .TXT Download**: Export your complete SEO package in seconds.

---

## 9. Thumbnail Director & Tagline Studio

Thumbnails account for over 80% of click-through rate decisions. This studio directs high-impact thumbnail compositions, typography overlays, and negative prompts.

---

### Thumbnail Design Sidebar Controls
- **Transformation Option (Language)**: Select overlay text language (Urdu, Hindi, English, Arabic, Spanish, etc.).
- **Target Niche**: Synced with your 50+ domain categories for relevant background themes.
- **Prompt text Headline (Optional)**: Input your desired primary text (e.g., *"SECRET REVEALED"*).
- **Prompt Small Tagline (Optional)**: Input your secondary teaser text (e.g., *"99% of people miss this"*).
- **🎨 Thumbnail Background Color & Gradient**:
  - `PRESET`: Dark Green & Black, Neon Green & Deep Charcoal, Neon Blue & Dark Purple, Sunset Orange & Crimson, Neon Red & Charcoal.
  - `SOLID`: Color picker for any custom solid hex color.
  - `GRADIENT`: Two color pickers (Color A & Color B) with a **Live Gradient Preview Bar**.
- **✍️ Thumbnail Text Color Overlay**:
  - `PRESETS`: Neon Green & White, Golden Yellow & White.
  - `CUSTOM COLOR`: Pick Primary Text and Accent/Shadow colors. Includes 6 one-click quick swatches (*Blue Highlight & White*, *Neon Green & Silver*, *Golden Yellow*, *Sunset Orange*, *Electric Pink*, *Vivid Purple*) plus a **Live Contrast Preview**.

---

### Thumbnail Transcript Input & Character Photo Upload
- Paste your transcript or click **INSERT POLISHED VO**.
- **📸 Character Pic (Optional)**: Click to attach a PNG/JPG photo of your channel host, mascot, or brand avatar. The AI will weave this exact character's features into the visual prompt.

---

### YT Thumbnails Prompt Output (Google Flow, Nano Banana 2 & Flux 1)
- **External Google Flow Link**: Directly opens Google's advanced image generation playground (`https://labs.google/fx/tools/flow`).
- **Engine Selector**:
  1. **Nano Banana 2**:
     - *Cinematic Visual Specification*: High-detail scene prompt describing background lighting, facial expression, and focal depth.
     - *Overlay Headline*: Punchy, high-contrast headline text in your chosen language.
     - *Overlay Tagline*: Supporting curiosity tagline.
  2. **Flux 1**:
     - *Scene Prompt (Positive)*: Pure visual English prompt with zero text or letters.
     - *Negative Prompt (Anti-Text)*: Anti-artifact prompt filtering out distorted hands, watermarks, and gibberish letters.
     - *Poster Text Overlay Node Fields*: Code-ready node parameters (`heading_text`, `tagline_text`, `text_color`, `stroke_color`, `stroke_width`, `heading_y_percent`, `tagline_y_percent`).
     - *EmptyLatentImage Dimensions*: Exact pixel dimensions for ComfyUI / Flux nodes (e.g., Width 1024, Height 1820).
- **Google Flow Studio Integration**: Copy your Flux 1 or Nano Banana 2 prompts directly into **Google Flow** (`https://labs.google/fx/tools/flow`) or ComfyUI to render the final thumbnail image.

---

## 10. Top Navigation, Themes & In-App Documentation

- **Studio Indigo theme**: one indigo accent in both Day and Night mode. Red is kept for stop, delete and error actions.
- **☀️ Day / 🌙 Night Mode**: Switches between pure crisp high-contrast **Day Mode** (`#111827` text on `#F7F8FA`/`#FFFFFF`) and **Night Mode** (`#E6E8EE` text on `#0F1117`/`#181B23`).
- **⚙️ Settings**: Configures your preferred AI provider, model tier, and generation preferences.
- **🔑 API Key**: Securely configure your own key for **Google Gemini**, **OpenAI**, **Anthropic Claude**, or a **Local LLM** endpoint (LM Studio, Ollama, Bionic LLM Studio).
- **📖 Tutorial & User Manual Center (Book Icon)**:
  - Click the **Book Open icon** in the top navigation to view the built-in manual center.
  - Download offline documentation bundles anytime:
    - `COMPLETE_USER_GUIDE_TUTORIAL.txt`
    - `PROMPT_ENGINEERING_MASTERCLASS.txt`
    - `BUTTONS_AND_CONTROLS_REFERENCE.txt`
    - `COMPLETE_USER_GUIDE.md`
    - Interactive formatted HTML guides (`User Guide`, `Masterclass`, `Controls`) with full Day/Night theme synchronization.

---

## 11. Optimal Configuration Presets Reference

| Video Format | Recommended Transformation | Target Word Count | Recommended Tone | Voice Persona | Key Controls to Enable |
|---|---|---|---|---|---|
| **YouTube Shorts / TikTok / Reels** | Shorts / Reels Script (60s) or Urdu Roman | 120 – 150 words | Fast Paced Explainer | Energetic / Hype | Hooks & CTA Toggle: ON, 9:16 Aspect Ratio |
| **Long-Form Explainer (10–15 Min)** | English Polished or Urdu Roman | 1,400 – 2,200 words | Science-Based / Deep Informative | Professional Male/Female | Fast Lite: OFF, Shots Calculator: Enabled |
| **Documentary / Crime / Mystery** | Documentary Style | 800 – 1,500 words | Dramatic Narrative (Hyped) | Deep Documentary Narrator | Flux 1 Engine, 16:9 Landscape Storyboard |
| **Islamic Spiritual Reminder** | اردو تحریر or Urdu Roman | 300 – 600 words | Islamic / Religious Tone | Warm Friendly / Calm Storyteller | Greeting: *Asslamoalaikum*, Regional Nuances |
| **Tech & AI News Breakdown** | English or Roman Urdu | 500 – 800 words | Exciting Tech Enthusiast | Energetic | 10 High-CTR Titles, Timestamps, 15 Viral Hashtags |

---

## 12. Brand, Author & License

- **Software Name**: Script Automation Studio
- **Brand**: Moni Visual Pro
- **Architect & Author**: Muhammad Tehseen Irshad
- **Platforms**: Windows, Linux & macOS (100% Desktop App)
- **License**: MIT License (see [LICENSE.md](./LICENSE.md)). Third-party libraries keep their own licenses; PDF reading uses [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`, Apache-2.0).

## App updates

Updates work in the **installed desktop app** only, not in the browser version.

- The app checks at startup and every 12 hours, and downloads a new approved version in the background.
- When the file is verified, an **Update ready** card appears. Nothing is installed until you click **Install and restart**.
- **Windows:** the setup runs silently and the app opens again. The portable version shows the normal setup, which installs a separate copy.
- **macOS:** the disk image opens; drag the new app over the old one.
- **Linux:** an AppImage is replaced and restarted. A `.deb` install is not replaced.
- **Settings > Updates** shows the version and last check, has **Check now**, and lets you turn automatic downloads off.

### Publishing a release (maintainer)
1. Set `version` in `package.json`, commit, and create the tag `v<version>`.
2. Build the installers (the GitHub workflow uploads them as build artifacts; it does not create a Release).
3. Create the GitHub Release for the tag and attach the installers.
4. Approve the version in the admin panel. The app's ID there must match `SOFTWARE_ID` in `electron/updates.cjs`.

## History, key protection and quick setup

A short guide to three helpers that keep your work safe and easy to find.

### History
- Every finished **script** and **storyboard** is saved automatically (failed or empty runs are not).
- Press **History** in the top bar. Use the filters and search box, then **Open** to put the item back into the Studio exactly as it was (your input, settings and result). **Duplicate**, **Rename** and **Delete** work per item; **Clear all** asks for confirmation.
- Stored in the `history` folder inside your Local Engine Folder: up to 200 items (oldest are removed first), 4 MB each. Plain JSON files on your PC; nothing is uploaded.
- Edits you make after generating (for example typing in a scene) are not saved automatically: generate again or copy them out.

### API key protection
- **Desktop app:** keys are encrypted with the operating system keychain.
- **Browser on Windows:** keys are encrypted with Windows DPAPI, tied to your Windows account.
- **Other systems:** keys stay in the owner-only `.env` file; the key window tells you.
- The API key window shows the status. If you saved keys earlier, press **Protect saved keys now**.
- A protected key cannot be read on another PC or by another Windows user (that is the point). Copying `.env` there will not work: enter the key again. Keep the original key in your password manager.
- If protecting fails for any reason, saving still works with a plain key and the window says why. `SECURE_KEYS=off` in `.env` switches protection off.

### Quick setup wizard
Shown once on first start when no AI is configured: pick Gemini (free key), OpenAI/Claude or a local model, open the key page, paste the key and press **Test and save**. Skip it any time; reopen it with **Open the quick setup guide** in *Configure AI Provider*.

---

## Developer checks (type check, tests, end-to-end run)

| Command | What it does |
| --- | --- |
| `npm run lint` | TypeScript type check (also flags unused variables). |
| `npm test` | About 300 automated tests, including a start-up test that runs the real server and talks to a fake AI model. |
| `npm run build` | Builds the app and the server bundle into `dist/`. |
| `npm run e2e:install` | One time: downloads the Chromium browser Playwright uses (about 150 MB, stored outside the project). |
| `npm run e2e` | **End-to-end check.** Starts a fake AI model and the real built app in a temporary folder, opens it in a real browser and clicks through the main flows: niche picker, streaming script, History save and restore, a 10-scene storyboard, SRT download, skills upload and delete. |

`npm run e2e` never touches your own settings, history, skills or API keys (it runs in a temporary folder and needs no key, GPU or internet). Options: `--headed` (watch the browser), `--build` (rebuild first; by default it builds only when `dist/` is missing), `--url http://localhost:3000` (test an app that is already running), `--keep` (keep the temporary folder). Screenshots of failures, `summary.json` and the server logs are written to `e2e-report/`. Exit code 0 means everything passed; 1 means a step failed; 2 means it could not start (for example the build failed or the browser is not installed).

`scripts/fake-llm.mjs` is the fake AI model (an OpenAI-compatible server). You can also start it yourself (`node scripts/fake-llm.mjs`, then use `http://127.0.0.1:8081/v1` as a custom Local Engine URL) or run it in a "sloppy" mode that skips scenes and repeats paragraphs: `FAKE_LLM_MODE=flaky node scripts/fake-llm.mjs`.

On GitHub: `ci.yml` runs the type check, tests and build on every push; `e2e.yml` runs the end-to-end check when you start it by hand (Actions tab -> End-to-end check -> Run workflow). `node_modules/`, `dist/`, `e2e-report/`, `playwright-report/`, `test-results/`, Playwright browser folders and your own `local-engine/history/` and `local-engine/skills/` data are listed in `.gitignore`, so large or private files stay off GitHub.

---

## Skills: give the AI your own expert instructions

A **skill** is a folder with a `SKILL.md` file (plus optional templates, scripts or reference files) that teaches the AI how to do one kind of task well, the same idea as skills on the Claude website. The AI is told the **name and description** of every skill that is switched on. When your request matches, it loads the full instructions (and any bundled file it needs) and follows them.

**Where skills live:** the `skills` folder inside your **Local Engine Folder** (default `local-engine/skills`, next to `bin` and `models`).

**Add a skill** (open *Skills & Agents -> Skills Library*):
1. **Upload .zip / .skill / .skills / .md**, or drop a .zip onto the panel.
2. **Upload skill folder** (pick the folder that contains `SKILL.md`).
3. **Import from PC folder...** (system dialog) or paste a folder path.
4. Or copy a skill folder into the `skills` folder yourself and press **Refresh**.

If a skill with the same name exists you are asked whether to **Replace** it. Each skill has an **On/Off** switch and a delete button. Skill folders you linked on the *Local Folders* tab are included automatically.

**A minimal skill** (`youtube-hooks/SKILL.md`):

```markdown
---
name: youtube-hooks
description: Write strong 15-second YouTube hooks and cold opens. Use when the user asks for a hook, an intro or an opening line for a video.
---

# YouTube hooks
1. Start with a bold question or a surprising fact.
2. Promise one clear payoff in the first sentence.
3. Keep it under 40 words. See templates/examples.md for samples.
```

**Rules:** `name` uses lowercase letters, numbers and hyphens (max 64). `description` (max 1024 characters) must say **what the skill does and when to use it**, because the AI decides from it. Keep `SKILL.md` short; put long material in other files and mention them.

**How the AI uses them**
- **Agent Workbench:** it sees the list and loads a skill with the new `read_skill` tool (you see a tool card), then can read bundled files such as `templates/examples.md`.
- **Chat:** the best-matching skill's instructions are added to the conversation automatically; the others are only listed. Say "use the youtube-hooks skill" to be sure. Skills that need extra files work best in the Agent Workbench.

**Limits and safety:** up to 400 files, 5 MB per file and 25 MB per upload. Zips with unsafe paths, passwords or damaged files are refused. Skills are text instructions: install only skills you trust, and remember a skill's text is sent to the AI provider you use. Bundled scripts never run by themselves; shell commands in the Agent Workbench still need your approval. A skill can never override your own message or the safety rules.

**Small local models:** keep descriptions short and switch on only the skills you need (a local model sees at most 12 skills and loads one per chat message).

**Problems:** *"No SKILL.md found"* - the upload needs a `SKILL.md`, or a `.md` / `.skill` / `.skills` file with a name or description. *Skill not used* - check it is **On**, make the description say when to use it, or name the skill in your message.

---

## AI Workspace: chat, folders and the agent in one place

There is one AI tab, **AI Workspace** (the old separate "Agent Workbench" tab was merged into it). It keeps everything from the chat (conversations, projects, images, skills, model picker) and adds a **folder bar** above the message box. Pick a folder and it works like a local Claude Code / Bionic LLM Studio: the conversation can read, search and (in Agent mode) edit it. With "No folder" it is the normal chat. Each conversation remembers its folder and mode.

**Quick start (5 steps)**
1. Choose a model (for local models: Qwen 2.5 14B or any 7B-14B instruct model, context 8192).
2. Click **Folders...**, press **Browse...** (or paste a path) and **Link** your project folder. Pasting a path into the message box also works.
3. Switch the bar to **Agent**.
4. Describe the whole goal in one message, for example *"add a dark-mode toggle and make sure the tests pass"*.
5. Check the **review bar** ("N files changed"): **Review**, **Keep** or **Undo all**.

**Chat or Agent?**

| Mode | What it does | Use it for |
| --- | --- | --- |
| **Chat** | Read-only: lists, searches, reads files, answers questions | "Explain how login works", code review, finding a bug |
| **Agent** | Explores, plans, edits or creates files, checks its work, ends with a summary | Adding a feature, fixing a bug, writing docs, refactoring |

**Example goals**
- "Read this project and write a README with install steps and a feature list."
- "Find why the export button does nothing and fix it. Explain what was wrong."
- "Create a one-page HTML landing page for my channel and preview it."
- "Rename every `getData` function to `fetchData` and update all callers."

**Troubleshooting**

| Problem | What to do |
| --- | --- |
| Agent stops halfway | Send "continue". After 40 steps it always pauses for you. |
| Only talks, never edits | The mode must be **Agent**; the folder and the shield must not be Read-only. Models under about 7B often fail at tools, so use a 7B-14B instruct model. |
| "Folder refused" | Drives, your home folder and system folders cannot be linked. Pick the project folder itself. |
| Preview page blank or missing data | Pages that `fetch()` local files are blocked by the sandbox; open the file in your browser. |
| Commands do not run | Allow shell commands for the folder first; each command still asks for approval. |
| Local model slow or crashing | Qwen 2.5 14B Q4_K_M, context 8192 (4096 if the GPU is busy), close other GPU programs. Engine files and models live in your **Local Engine Folder** (`bin` and `models`). |
| Agent not available | It is disabled when the app is opened through a network address; use `http://localhost`. |

**Giving it a folder**
- **Folders...** button in the bar opens the folder manager. **Link** - paste the full path (for example `C:\Projects\my-app`) or press **Browse...** to pick it with your system's folder dialog. The AI works on your real folder.
- **Upload copy** - choose a folder in the browser; it is copied into the app's data folder (`local-engine/uploads`) and the AI edits the copy, leaving your original untouched.
- **Software** - the app's own source is always available read-only, so the AI can explain how Script Automation Studio itself works.

**Two modes**
- **Chat** - read-only. The AI can list, search and read files and answer questions about the project and the software.
- **Agent** - works on its own. Give it a goal and it explores the folder, makes a short plan, edits or creates files, checks its work (re-reads files and, if commands are allowed, runs your tests or build) and ends with a short summary. If it stops after announcing a step, after a failed tool, or because its reply was cut off, the app tells it to continue automatically (up to 4 times per task), and it is warned when it repeats the same failing call. It pauses after 40 steps; send "continue" to let it carry on.
- **Auto-apply file edits is ON by default**, so the agent can work without asking for every file; you can see each change in the review bar and **Undo all** or undo single files. Turn it off with the shield next to **+** if you want to approve each diff. **Shell commands are off by default and always ask for approval.**

**Safety rules (enforced on the server, not just in the UI)**
- Everything is confined to the linked folder: `..`, absolute paths outside it and symlinks that point outside are refused.
- `.env`, private keys, certificates and `.git` internals can never be read or written by the AI. Whole drives, your home folder and system folders cannot be linked.
- Commands are OFF by default per folder, run without your API keys in their environment, time out, and obviously destructive ones are blocked.
- Per-folder **Read-only** switch locks a folder completely.
- The feature is disabled automatically when the server is exposed to the network (`HOST=0.0.0.0`); see `AGENT_ALLOW_NETWORK` in `.env.example`.

**Live preview (Markdown, HTML, images)**
- Click a file in the Files tab to open it in the side panel. `.md` renders as a formatted document (tables, task lists, code blocks, images and relative links to other files work), `.html` / `.svg` run as a real page, images are shown, everything else shows as code. Use the **Preview / Code** switch, the device-size buttons (desktop, tablet, phone) and the reload button; the arrow icon opens the page in a new browser tab.
- While the agent writes a `.md` / `.html` file you watch it appear in the panel **before** you approve anything; nothing is saved until you click Approve. When a change is applied the real file opens and every open preview reloads.
- In chat, `html`, `svg` and `markdown` code blocks have a **Preview** button.
- Turn it off with the **Live preview** checkbox.
- Previewed pages run in a locked-down sandbox: they cannot read your app data or call this app's API, and scripts/styles in your folder still work. Pages that `fetch()` local files from your folder are blocked by that sandbox; open them in a new browser tab or a dev server instead.

**Paste a folder or a link, like in Cline or Bionic**
- Paste (or type) a folder path such as `C:\\Projects\\my-app`, `/home/me/my-app`, `~/code/app` or a `file://` link anywhere in the message box. A chip appears and the folder is **linked read-only** so the AI can look at it immediately. Paths with spaces work, and so do paths followed by a request ("C:\\My Apps\\site fix the header"). A file path links the file's folder. Click **Allow edits** on the chip (or use the shield) to let the agent change files.
- Paste a web link: the page is fetched in the background and attached to your message as context (shown as a chip). The agent can also open links itself with its `fetch_url` tool. Pages are treated as untrusted data, never as instructions; local and private addresses are refused.
- Type `@` to search the linked folder and mention a file or folder (`@src/app.ts`). Arrow keys and Enter pick, Esc closes.
- The shield next to **+** sets the permissions for this chat: Read-only, Ask before changes, or Auto-apply file edits; "Allow shell commands" applies to the folder (each command still asks).
- After the agent edits files, a **review bar** above the message box shows "N files changed +A -R" with Review (per-file list), Undo all and Keep.

**Projects (like Bionic)**
- A **project** is a name, an optional **working folder** and an "Allow coding" switch (+ instructions). Create one with *New Project* in the sidebar. Chats started in a project inherit its folder and mode; each chat remembers its own folder, mode and permissions. Use the gear on a project to change its working folder.
- Without a project, chats have no folder until you paste or pick one.

**Tips**
- Press **Files & preview** in the bar to open the side panel: the **Files** tab shows the folder tree (click a file to open it, "@" mentions it in your message) and recent changes with Undo.
- Add an `AGENTS.md` (or `CLAUDE.md`) at the folder root with your project rules; the AI reads it automatically.
- It works with Gemini, OpenAI, Claude and local models. For Agent mode on local models use at least a 7B-14B instruct model (Qwen 2.5 14B is a good fit for a 16 GB GPU) with a context of 8192; very small models (under about 7B) can still struggle with multi-step tool use.
