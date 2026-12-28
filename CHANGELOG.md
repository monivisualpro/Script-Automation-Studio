# Changelog

## 0.0.0

First version with in-app updates. Numbering restarts here; earlier history is in README.md and QA_REPORT.md.

### Added
- Studio Home screen with one-click presets, and a step-by-step view.
- Long attached documents: optionally send only the parts about your question (offline keyword search).
- Compare two models side by side.
- Memory: preferences you write in Settings are used in chat.
- Backups include script History.
- Approximate tokens per second under streamed answers.
- Backup and restore in Settings > General (API keys are never included).
- Settings tabs: General, Prompts and About.
- Saved prompts and a rough token count in the chat.
- Search Wikipedia from the chat (free, no key); results are attached with source links.
- Edit & resend: edit an earlier message in a new copy of the chat.
- Ctrl/⌘+K command menu.
- Animations follow the system "reduce motion" setting.
- Update check, verified background download, "Update ready" card and Settings > Updates (desktop app).
- Import of PDF and Word (.docx) files without an API key.
- Skills from .skills, .skill, .md and .zip files.
- Linux AppImage build target.

### Changed
- Studio: smaller banner, step links, rarely used settings under "Advanced options".
- Duplicate Settings and Studio buttons removed from the AI Workspace.
- The day/night image logos are replaced by the app name.
- One "Studio Indigo" color theme replaces the Red/Blue switcher.
- Roomier cards, panels and dialogs on screens 1024px and wider.

### Fixed
- "Workspace not found" appeared when a previously selected folder no longer existed.
- Chat attachments from PDF files arrived empty.
- mmproj files were listed as separate models; they are now loaded with their vision model.
