


## v1.5.2 (end-to-end check)

- New `npm run e2e` (`e2e/run.mjs`, `e2e/scenarios.mjs`): builds if needed, starts `scripts/fake-llm.mjs` and the real `dist/server.cjs` in a temporary folder, drives the real UI with Playwright (niche picker, streaming script, History save and restore, 10-scene storyboard, SRT download, skills upload/toggle/delete, key-protection route, no page errors). Failure -> screenshot + logs in `e2e-report/`, exit code 1; cannot start -> exit code 2.
- New integration tests (`tests/startup.smoke.test.ts`): the real bundled server, with real routes and real prompts, against the fake model over real HTTP: storyboard (JSON and live stream), script (JSON and live stream), a 2,000-word script written in parts, and a sloppy model (skips scenes, repeats paragraphs) which must still yield every scene and no repeated paragraph.
- **Bug found and fixed by those tests:** `/api/generate` crashed with "Cannot read properties of undefined (reading 'toUpperCase')" when `voicePersona` (or `tutorialTone`) was missing; defaults are now used. The app always sends both, so users were not affected.
- `.gitignore`: `e2e-report/`, `playwright-report/`, `test-results/`, `blob-report/`, `.playwright/`, `ms-playwright/`, `.cache/`, `local-engine/history/`, `local-engine/skills/` (plus the existing `node_modules/` and `dist/`). Checked with real `git check-ignore`: these are ignored while `e2e/`, `scripts/fake-llm.mjs`, `.env.example` and the `.gitkeep` files stay tracked.
- `playwright` added to devDependencies; `e2e.yml` workflow is manual-run only.

**Checked here:** the browser steps ran green (11/11) against a stand-in backend with the app's real UI code; failure and exit-code paths were exercised; the real server + fake AI integration tests pass (260 tests total).
**Not run here:** the full `npm run e2e` path with the real `npm run build` (Vite) and real Express, because those packages cannot be installed in this sandbox. If the first run on your PC fails, `e2e-report/` has the screenshot and logs: please send them.

## v1.5.1 (internal clean-up, no change on screen)

`App.tsx` went from 5,640 to 3,703 lines. Moved out verbatim into their own files: `ShotsCalculatorPanel` (+ pure `lib/shotsCalc.ts`), `ThumbnailDirectorCard`, `YoutubeStrategistCard`, `VoicePersonaCard`, `NicheDropdownCard`, `ToneDropdownCard`, `LanguageDropdownCard`, `TargetAudienceCard`, `TargetRegionsCard`, `ScriptLengthCard`, `GreetingsPrefixCard`, `CustomHookCard`, and the option lists (`lib/studioData.ts`). The blocks were moved by a script that finds every variable a block uses (with the TypeScript compiler) and passes exactly those as props, so no name can be missed; the compiler then checked the result.

**Checked:** compiler diff against v1.1.0 (0 new errors, 0 unused code with `noUnusedLocals`), 258 tests, and the **whole real app mounted in headless Chromium** with the app's real CSS against a fake backend: niche picker, streaming script with typing, History autosave and restore, storyboard generation with scene cards and export buttons, no page errors. Every new card was also rendered on its own.

**Not checked:** the browser test used stand-in icons and a fake AI backend (not a real model or the real Express server); that test is not part of the zip. `App.tsx` is still large (script/transcript panels, CTR and thumbnail output panels remain in it).

## v1.5.0 changes

| Area | Change | How it was checked |
| --- | --- | --- |
| History | Auto-saves finished scripts and storyboards (one JSON file per item in `history/`), History window with filter, search, open, duplicate, rename, delete, clear | 7 store tests (ids cannot escape the folder, 4 MB limit, damaged file skipped, 200-item limit, Urdu), 2 client tests, routes run inside the real server start-up test, the real window driven in headless Chromium with the app's real CSS |
| API key protection | Windows DPAPI (PowerShell, secret passed on stdin) or Electron OS keychain; round-trip check before saving; falls back to plain text with a reason; keys that cannot be unlocked are never used; status + "Protect saved keys now" | 8 tests with a fake PowerShell and fake keychain, 3 server start-up tests (status route, refusal on systems without a backend, start-up with an un-unlockable key) |
| Quick setup wizard | First-run guide (provider, key link, test and save, local option, skip / reopen) | Real component driven in headless Chromium against a fake save endpoint: empty key, bad key, provider switch, quoted key, success, skip, local path |
| Code health | `SceneCard` moved out of `App.tsx`; `noUnusedLocals` and `noFallthroughCasesInSwitch` enabled (0 errors); dialogs use the same surface colours | Compiler diff vs. v1.1.0 (0 new), SceneCard rendered in all states in Chromium |

Test suite: 258 tests pass.

**Not verified here:** Windows DPAPI / PowerShell and the Electron keychain were never run (Linux sandbox): the code is tested with fakes and has a round-trip check plus a plain-text fallback so saving can not break, but please test on your PC: save a key, restart the app, check the status line, run a script. Not done: CTR and Thumbnail live typing (structured output), further splitting of `App.tsx` (still ~5,600 lines), ESLint.

## v1.4.0 changes

| Area | Change | How it was checked |
| --- | --- | --- |
| Skills Library | `skills/` folder in the Local Engine Folder; upload `.zip`/`.skill`/`SKILL.md`/folder, import from disk, On/Off, delete; chat gets the matching skill, the agent gets `read_skill` | 16 library tests (incl. zip-slip, absolute paths, encrypted zip, zip bomb, name rules), 5 agent end-to-end tests through the real routes, the real panel driven in headless Chromium against the real routes (upload, replace prompt, folder upload, hostile zip, toggle, delete) |
| Local engine | Memory estimate vs free GPU memory (nvidia-smi), verdict, "Use context N", CUDA tip | 7 tests (`memoryEstimate`); numbers are estimates, not measurements |
| Long scripts | Targets above ~1,800 words are written in ~900-word parts with outline, previous-part tail, retry of short/repeated parts | 7 tests with a fake model (early stop, loop, recap, abort, failing outline) |
| Storyboards | Visual bible; duplicate-scene detection; scenes placed by id; export CSV/JSON/SRT; retry-failed button; Ctrl+Enter | 9 generator tests, 2 id-alignment tests, 5 export tests |
| Typing effect | Word-by-word component | Run in headless Chromium: gradual growth, exact final text, replacement converges, caret on/off, Urdu |
| Network password | `APP_ACCESS_PASSWORD` (Basic auth) when `HOST` is not loopback | 4 tests |
| Start-up safety | Bundles the real `server.ts` like `npm run build` and starts it against a stand-in for Express that rejects undefined route handlers; calls real skills/engine routes | 4 smoke tests; also proven to fail on the v1.3.0 bug and on a use-before-declare bug |
| Compile safety | Every change was compared with the original v1.1.0 compiler output (options mirror `tsconfig.json`, tests included) | 0 new errors |
| CI | `.github/workflows/ci.yml`: type check, tests and build on every push | not run here (no GitHub) |

Test suite: 235 tests pass (`npm test`).

**Mistakes found while testing (fixed):** a skipped scene in the middle of a batch used to shift the later scenes onto wrong numbers; a repeated scene was only compared with the scene directly before it; the first draft of the password guard was registered before the variable it uses was declared (caught by the compiler check before release).

**Not verified / not done**
- No real model, GPU, Windows folder dialog or full Vite build could be run here. The panel and typing component were rendered with the app's real Tailwind CSS, not the whole app. Please run `npm run lint`, `npm test` and `npm run build`, then try: load Qwen 2.5 14B, a 30-scene storyboard, a skill upload.
- Keys are still stored in `.env` (an OS keychain needs a native module).
- Not built: first-run setup wizard, history of past scripts/storyboards, splitting `App.tsx`, stricter TypeScript / ESLint. CTR and Thumbnail tabs still show a progress bar instead of live typing (their output is structured data).
- Memory numbers for models are estimates (weights + context + buffers); real use depends on the llama.cpp build and drivers.

## v1.3.1 hotfix

v1.3.0 failed to build (`tsc`) and would also have crashed at start-up. **Cause (my mistake in the dead-code cleanup):**
1. I removed the unused rate-limit hook `aiBurstLimiter` from `server.ts`, but `server/agentRoutes.ts` still required it (`TS2345`; at runtime Express would refuse to register `/api/agent/step`).
2. A search-and-replace turned `const res = await fetch("/api/chat/storage")` into a bare `await fetch(...)` in the chat workspace loader, which still read `res` (`TS2304`).

**Fixed** in both files. **Why it was not caught:** the automated tests fake the server/route wiring and do not compile the React code, and my compiler check was filtered to a few error codes; I saw `TS2345` and wrongly assumed it was old.
**Now:** (a) the full compiler output is diffed against the original v1.1.0 for any *new* error, (b) new `tests/wiring.test.ts` fails if `server.ts` and the agent routes disagree about their dependencies or a removed helper is still referenced.

## v1.3.0 changes

**Security / QA audit - what was checked**
- No `eval`, `new Function`, `innerHTML` or `dangerouslySetInnerHTML` in the app code; shell/child-process use is limited to the local engine, the folder dialog, opening the browser and the permission-gated agent shell.
- Host/Origin guard (blocks DNS-rebinding and cross-site calls), body-size limit, JSON error handling, `.env` writer (key allow-list, newline stripping, mode 0600), model download (HTTPS only, `.gguf` only, destination confined to the models folder, validated redirects), Electron (`contextIsolation`, `sandbox`, no `nodeIntegration`, permission handler).

**Fixed**
| Finding | Fix |
| --- | --- |
| Electron link check used a string prefix, so `http://localhost:3000@evil.com` passed as "the app" | Compare the parsed hostname and port (`electron/main.cjs`) |
| CSP allowed `unsafe-eval` in production, unused image hosts and framing by `*.google.com` | Production CSP without `unsafe-eval`; `img-src 'self' data: blob:`; `frame-ancestors 'self'`; added `object-src`, `base-uri`, `form-action`, COOP |
| Unknown `/api/*` routes returned the app's HTML page | JSON 404 |
| Server could be exposed with no warning (`HOST=0.0.0.0`) | Loud startup warning |
| `server/encryption.ts` implied keys were encrypted; it was unused and created a secret file on import | Removed; README now states keys are stored in `.env` (not encrypted) |
| "Fast Lite Mode" toggle was sent but ignored by the server | Wired into the script prompt; label typo fixed |
| Night-mode CSS forced every border transparent with `!important`, hiding selected/active borders | Removed; faint hairline default border instead |
| `dark:` classes followed the OS theme, not the app's Night/Day switch | Custom variant bound to `.night-theme` |

**Removed (dead code):** `generateContentWithRetry`, `formatGeminiErrorMessage`, `isStandaloneMode`, no-op `writeRateLimiter` / `aiBurstLimiter` / `apiRateLimiter`, `LOCAL_ENGINE_BIN_DIR`, `LOCAL_ENGINE_MODELS_DIR`, `THEMES`, Image Studio stubs in `AuthContext`/`App`, the "Generate Image in Studio" button, unused state, handlers and imports in `App.tsx` and `DesktopAIChatWorkspace.tsx`.

**Theme / UX:** cooler layered Night/Day surfaces (182 colour values changed consistently), keyboard focus rings, `prefers-reduced-motion`, `color-scheme` for native controls, thin scrollbars everywhere; `tests/themeContrast.test.ts` checks WCAG contrast of every text/surface pair.

**Known / not changed**
- Keys are stored in plain text in `.env` (owner-only). An OS keychain would be the next step.
- The app has no login: with `HOST=0.0.0.0` anyone who can reach the port can use your API keys.
- White text on the red/blue brand buttons is about 3.9:1 / 4.2:1 (fine for large or bold text, below 4.5:1 for small text); the brand colours were kept.
- `run-app.bat`/`.sh` still generate an unused `ENCRYPTION_SECRET` (harmless; not edited because the `.bat` file could not be tested here).
- Visual result of the new theme was not viewed in a browser (none available here); please look at both Night and Day mode.

## v1.2.0 changes

| Area | Change | Verified by |
| --- | --- | --- |
| Local engine folder | New configurable Engine Folder holding `bin/` and `models/` (Browse dialog or pasted path, created automatically, Reset Default); routes `/api/local-engine/engine-dir` and `/api/local-engine/pick-folder` | `tests/engineFolder.test.ts` |
| Live output | `/api/generate` and `/api/generate-scenes` stream Server-Sent Events; client types text word by word (`src/lib/typewriter.ts`, `useTypewriter`, `TypedText`) and the centre progress overlay was removed | `tests/typewriter.test.ts` |
| Scene calculation | **Root cause:** all scenes (e.g. 75 x 15 lines) were requested in one reply, so the JSON was cut off or short and the count was never checked. Now the transcript is split into exactly N beats in code, scenes are written in small batches, verified, missing ones retried, failures reported; Regen uses the scene's own beat; SCENES input can be cleared; calculator no longer pushes half-typed values and warns above 500 | `tests/sceneBatching.test.ts` |
| YouTube CTR | Chapter times computed from the video length and passed to the model | `tests/timestamps.test.ts` |
| Gemini keys | Link and messages now point to https://aistudio.google.com/api-keys | manual review |

Test suite: 165 tests pass (`npm test`). Not verified: a real model run, a real Qwen 14B load on the RTX 4080 Super, the Windows folder dialog, and how the typing looks in a real browser (no GPU, network or browser in the build environment). CTR, thumbnail and topic tabs still use one-shot requests (their output is structured JSON), so they show the progress bar rather than typing.

## v1.1.0 changes

| Area | Change | Verified by |
| --- | --- | --- |
| Local engine | Size-based load timeout (4-15 min), stalled engine is killed, `-np 1`, automatic low-memory retry (context 4096, then ~65% GPU layers), Qwen 2.5 14B in catalog | `tests/localEngine.test.ts` |
| Script generation | Repeat penalties + token cap for local models, no-repetition prompt rule, `server/textDedupe.ts` clean-up of repeated paragraphs/sentences/headings | `tests/textDedupe.test.ts` |
| Agent mode | Autonomy rules in system prompt, automatic continue on stall / truncation / give-up, repeated-call guard, 40 steps, larger local output budget, auto-apply file edits default on | `tests/agentLoop.test.ts` (19 tests), agent suites |
| UI | Removed Image Generation Studio Engine setting and the storage tag in the AI Workspace sidebar | type-check shows no new errors |
| Docs | README, user guides (md/txt/html), controls reference and in-app Tutorial updated | manual review |

Not verified in this release: a real Qwen 14B load on an RTX 4080 Super and a visual check of the UI (no GPU or browser in the build environment).

## Round 3 - "chat workspace generates nothing"
**Root cause:** `/api/chat/stream` aborted the generation on `req.on("close")`. Since Node 16 that event fires as soon as the
request body has been read, so every reply was cancelled before the first token; the route then ended the response with no
error, and the UI showed an empty bubble. Fixed with `res.on("close")` (regression test in `tests/chatStream.test.ts`).

Also fixed:
- Empty replies (stream closed early, model returned nothing, reasoning-only output) now show a clear error, never a blank bubble.
- Local engine: shared SSE parser (CRLF, last line, `reasoning_content`), real error shown when the auto-started engine rejects the request.
- Chat data loss: auto-save no longer turns on after a failed load (it overwrote saved chats with an empty state); disk writes are
  atomic (temp + rename) with rolling `.bak` and a `.before-empty.bak` safety copy; corrupt files are preserved as `.corrupt-<time>`.
- Prompt Optimizer and stream errors show the server's real message.
- 56 more buttons now have screen-reader labels (taken from their existing `title`); CI/lockfile, `.env.example`, `.gitignore` restored.

## Round 4 - deeper scan of the uploaded code
- OpenAI / Claude streaming: errors that arrive *after* the 200 response started (overloaded, rate limit) were silently
  swallowed, producing cut-off or empty answers. Now thrown and shown to the user. All providers share one tested SSE parser
  (`server/sseStream.ts`: CRLF, chunk-split events, final line without newline, reasoning-only output) - `tests/sseStream.test.ts`.
- Note: with the localhost guard on (default), opening the app through a custom host name or LAN IP is refused; set `HOST=0.0.0.0`
  deliberately if you want that.
- Reviewed with no change needed: file-size limits in `/api/parse-file`, local-skills file caps, Claude message merging.


## Round 5 - Agent Workbench (new feature)
New tab with folder-aware **Chat** (read-only) and **Agent** (approved edits, undo, optional commands) modes. See README.
- `server/workspace.ts` - confined file tools, secret blocking, two-step propose/approve, journaled undo, command runner, native folder picker, uploads.
- `server/agentProtocol.ts` - provider-independent tool protocol (works with local models), robust parser, history trimming, app knowledge.
- `server/agentRoutes.ts` / `agentTools.ts` - REST + streaming routes. `src/lib/agentLoop.ts` + `src/components/AgentWorkbench.tsx` - UI.
- 67 tests (`npm test`): path/symlink escapes, secret blocking, approval single-use, undo, CRLF preservation, command env scrubbing,
  tool-call parsing, and an end-to-end test running the real client loop against the real routes with a scripted model.
- Restored `.dockerignore` (was missing from the uploaded copy; without it `.env` API keys are baked into Docker images).
- Not verified in a live browser/Electron window (no network in the review sandbox), and not yet verified with a real model:
  tool-use quality varies by model.

## Round 6 - Live preview (Markdown / HTML)
Side panel next to the chat: rendered Markdown, sandboxed HTML/SVG, images, code view; draft streaming before approval; chat code-block previews.
- Server: `GET /api/workspaces/:id/raw/*` and `POST/GET /api/preview/snippet` serve previews with `Content-Security-Policy: sandbox allow-scripts ...`
  (no `allow-same-origin`, so a previewed page can never touch this app's origin, even if its URL is opened directly). Same safety rules as `read_file`
  (confined paths, secrets blocked). Opaque ("null") origins may only GET, so a previewed page cannot POST to the agent APIs.
- Client: `src/lib/markdown.ts` (safe parser: raw HTML stays text, `javascript:`/`data:` URLs filtered, no catastrophic backtracking),
  `MarkdownView`, `PreviewPanel`, `previewPaths`. Chat messages are now rendered as Markdown too (lists, tables, headings, copy buttons).
- 88 tests total (`npm test`). Not verified: how it looks/behaves in a real browser or Electron window (no network/GUI in the review sandbox).

## Round 7 - one workspace (chat + agent merged)
- The separate Agent Workbench tab is gone. The chat workspace (now "AI Workspace") gets a folder + mode bar; conversations store their
  folder/mode, agent tool calls, diffs and approvals as messages inside the session (saved with it), and the Files / live-preview panel
  sits on the right. Plain chat is unchanged when no folder is selected (agent cards are never sent to the model).
- New: `src/hooks/useAgentFolders.ts`, `AgentFolderBar`, `AgentCards`, `AgentFilesTree`, `src/lib/agentSession.ts` (tested).
- **Root cause of two build errors you reported** (`this.props`, `key` on a component): the project has no React type definitions
  (`@types/react` is not in package.json), so TypeScript treats `react` as untyped. Code that is only valid with real types (class
  components, `key` on plain function components, un-annotated generics) then fails `tsc`. Fixed in the code; verified by compiling the
  whole project the way your machine does (non-strict, untyped React) with every error shown, and comparing with the original upload.
- Optional follow-up: add `@types/react` and `@types/react-dom` (^19) to devDependencies for real type checking. This will likely
  surface existing type issues across the older code, so do it deliberately, not as a surprise.

## Round 8 - Bionic / Cline / VS Code style UX + paste a folder or link
Research: LM Studio Bionic docs (projects = the agent's workspace with a working folder and an "Allow coding" switch; sessions per task;
per-session code permissions; files panel with git branch), Cline (@file/@folder/@url with search, plan/act, auto-approve, checkpoints),
VS Code agent mode (review pill with N files / Keep / Undo, checkpoints before each request, approval for terminal commands).
- Paste detection (`src/lib/pasteDetect.ts`): Windows/UNC/POSIX/`~`/`file://` paths (quoted, with spaces, followed by text) and links; conservative
  (no false positives on "and/or", dates, URL paths). The server confirms (`/api/workspaces/inspect-path`), refuses system folders/home/drives.
- Folders paste -> linked read-only automatically (never silently writable); another folder while editing needs a click. Links -> fetched server-side
  (`server/webFetch.ts`: SSRF-safe, every redirect validated, size/time limits, HTML->text), attached as hidden "untrusted" context; agent tool `fetch_url`.
- Projects own a working folder + Allow coding (ProjectDialog); per-chat permissions shield; `+` menu; `@` file mentions (`/api/workspaces/:id/find`);
  review pill with Undo all; Files tab shows working directory and git branch; context-aware hero.
- Bug found on the way: lowercase `a:/b` was detected as a Windows drive path (fixed + tested).
- 132 tests. Compile-checked in the same mode as your machine (non-strict, React untyped, all errors shown). Not verified: how it looks/feels in a real
  window. Not built: Bionic's multi-tab/background sessions, voice input, remote "location" picker, Cline's per-step checkpoint restore (undo is per change / all).
