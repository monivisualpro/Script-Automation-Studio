/** Settings tabs: General, Prompts and About. */
import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getThemeConfig } from "../lib/themeConfig";
import { loadPrompts, savePrompts } from "../lib/prompts";
import { makeBackup, restoreBackup } from "../lib/backup";
import { ChatTool, toolOn, setTool } from "../lib/chatTools";
import { useUpdates } from "./UpdatePanel";
import { GeneralPanels } from "./GeneralPanels";
import { loadMemory, MEMORY_KEY, MEMORY_MAX } from "../lib/memory";
import { exportHistory, importHistory } from "../lib/historyBackup";

export function SettingsExtras({ tab, onClose }: { tab: "general" | "prompts" | "about"; onClose: () => void }) {
  const { currentTheme, setCurrentTheme, setIsTutorialModalOpen } = useAuth();
  const theme = getThemeConfig(currentTheme);
  const [list, setList] = useState(loadPrompts);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const version = useUpdates().state?.current || __APP_VERSION__;
  const [memory, setMemory] = useState(() => loadMemory());
  const box = { borderColor: theme.cardBorderCode, color: theme.textColorCode };
  const button = "px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-40";
  const update = (next: typeof list) => {
    try {
      savePrompts(next);
      setList(next);
      setError("");
    } catch {
      setError("Could not save. Browser storage may be full.");
    }
  };
  const download = async () => {
    let file: string;
    try {
      file = JSON.stringify({ ...JSON.parse(makeBackup(localStorage)), history: await exportHistory() });
    } catch (err: any) {
      setError(err?.message || "Backup failed.");
      return;
    }
    const url = URL.createObjectURL(new Blob([file], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `script-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const restore = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 200 * 1024 * 1024) throw new Error("The backup file is too large.");
      const text = await file.text();
      restoreBackup(localStorage, text);
      const { skipped } = await importHistory(JSON.parse(text).history);
      if (skipped) window.alert(`History is full: ${skipped} older item(s) were not restored.`);
      window.location.reload();
    } catch (err: any) {
      setError(err?.message || "Restore failed.");
    }
  };
  const open = (show: (v: boolean) => void) => () => { onClose(); show(true); };

  return (
    <div className="space-y-3 text-sm" style={{ color: theme.textColorCode }}>
      {tab === "general" && (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} style={box} onClick={() => setCurrentTheme(theme.isLight ? "Night" : "Day")}>
              {theme.isLight ? "Switch to Night mode" : "Switch to Day mode"}
            </button>
            <button type="button" className={button} style={box} onClick={open(setIsTutorialModalOpen)}>Tutorial guide…</button>
          </div>
          <fieldset className="space-y-1">
            <legend className="font-bold">Chat tools</legend>
            {([["wiki", "Search Wikipedia"], ["google", "Google search (SafeSearch, opens in browser)"], ["compare", "Compare models"]] as [ChatTool, string][]).map(([id, label]) => (
              <label key={id} className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" role="switch" defaultChecked={toolOn(id)} onChange={(e) => setTool(id, e.target.checked)} />
                {label}
              </label>
            ))}
          </fieldset>
          <p>Shortcut: <kbd>Ctrl/⌘ + K</kbd> opens the command menu.</p>
          <label className="block">
            <span className="block mb-1 font-bold">Memory</span>
            <span className="block mb-1">Your preferences for every chat answer. Sent to the model you use, including cloud models. Do not write passwords or keys.</span>
            <textarea value={memory} rows={3} maxLength={MEMORY_MAX} placeholder="Reply in Roman Urdu…" className="w-full rounded-xl border bg-transparent px-3 py-2" style={box}
              onChange={(e) => {
                setMemory(e.target.value);
                try { localStorage.setItem(MEMORY_KEY, e.target.value); } catch { setError("Could not save. Browser storage may be full."); }
              }} />
          </label>
          <GeneralPanels colors={{ accent: theme.accentColor, text: theme.textColorCode, muted: theme.secondaryTextColorCode, card: theme.cardBgCode, border: theme.cardBorderCode }} />
          <p className="font-bold">Backup</p>
          <p>Chats, projects, skills, prompts and preferences. Script History is included; API keys are not. The file is not encrypted.</p>
          <button type="button" className={button} style={box} onClick={() => void download()}>Download backup</button>
          <label className="block">
            <span className="block mb-1">Restore from a backup file</span>
            <input type="file" accept=".json,application/json" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {error && <p role="alert">{error}</p>}
        </>
      )}
      {tab === "prompts" && (
        <>
          <input aria-label="Prompt name" placeholder="Prompt name…" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className="w-full rounded-xl border bg-transparent px-3 py-2" style={box} />
          <textarea aria-label="Prompt text" placeholder="Prompt text…" value={text} onChange={(e) => setText(e.target.value)} maxLength={20000} rows={4} className="w-full rounded-xl border bg-transparent px-3 py-2" style={box} />
          <button type="button" className={button} style={box} disabled={!title.trim() || !text.trim() || list.length >= 100}
            onClick={() => { update([...list, { id: `p${Date.now()}`, title: title.trim(), text }]); setTitle(""); setText(""); }}>
            Save prompt
          </button>
          {error && <p role="alert">{error}</p>}
          {!list.length && <p>No saved prompts yet. Saved prompts appear above the chat box.</p>}
          <ul className="space-y-1">
            {list.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2" style={box}>
                <span className="truncate">{p.title}</span>
                <button type="button" className={button} style={box} onClick={() => window.confirm(`Delete "${p.title}"?`) && update(list.filter((x) => x.id !== p.id))}>Delete</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {tab === "about" && (
        <>
          <section className="rounded-2xl border p-4" style={box}>
            <img src="/favicon.svg" alt="" width={72} height={72} className="float-left mr-4 h-[72px] w-[72px]" />
            <h3 className="text-base font-extrabold">Script Automation Studio</h3>
            <p>Version <strong>{version}</strong> · {(window as any).desktopApp?.platform || "browser"}</p>
            <p>Developed by <strong>Muhammad Tehseen Irshad</strong>, Moni Visual Pro</p>
          </section>
          <section className="rounded-2xl border p-4 space-y-2" style={box}>
            <p className="text-xs uppercase tracking-widest opacity-70">Script Automation Architect</p>
            <h3 className="font-bold">Muhammad Tehseen Irshad</h3>
            <div className="flex flex-wrap gap-2">
              <a className={button} style={box} href="https://www.youtube.com/@monivisualpro" target="_blank" rel="noopener noreferrer">YouTube ↗</a>
              <a className={button} style={box} href="https://www.instagram.com/monivisualpro" target="_blank" rel="noopener noreferrer">Instagram ↗</a>
              <a className={button} style={box} href="https://web.facebook.com/monivisualpro" target="_blank" rel="noopener noreferrer">Facebook ↗</a>
              <a className={button} style={box} href="https://www.tiktok.com/@monivisualpro" target="_blank" rel="noopener noreferrer">TikTok ↗</a>
              <a className={button} style={box} href="https://wa.me/923036557989" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>
              <a className={button} style={box} href="https://www.linkedin.com/in/monivisualpro" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
            </div>
          </section>
          <section className="rounded-2xl border p-4 space-y-1" style={box}>
            <h3 className="font-bold">About Moni Visual Pro</h3>
            <p>VFX, 3D animation and motion design tutorials, plugins, portfolio and freelance services.</p>
          </section>
          <section className="rounded-2xl border p-4 space-y-1" style={box}>
            <h3 className="font-bold">About this software</h3>
            <p>Writes and rephrases scripts, makes storyboard and thumbnail prompts, and has an AI workspace. It works with local models or your own cloud provider.</p>
            <p><strong>Chat engine:</strong> llama.cpp (MIT). <strong>App:</strong> Electron, React, TypeScript, Vite and Tailwind.</p>
            <p>The app’s own code is MIT licensed. AI models keep their own licences. No account or sign-in.</p>
          </section>
          <section className="rounded-2xl border p-4 flex flex-wrap gap-2" style={box}>
            <a className={button} style={box} href="https://monivisualpro.web.app/" target="_blank" rel="noopener noreferrer">Moni Visual Pro website ↗</a>
            <a className={button} style={box} href="https://github.com/monivisualpro/Script-Automation-Studio" target="_blank" rel="noopener noreferrer">Source code on GitHub ↗</a>
            <a className={button} style={box} href="https://github.com/monivisualpro/Script-Automation-Studio/releases" target="_blank" rel="noopener noreferrer">Latest release and downloads ↗</a>
          </section>
        </>
      )}
    </div>
  );
}
