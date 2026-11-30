import React, { useRef, useState } from "react";
import { AlertTriangle, Bot, Eye, FolderOpen, Link2, Loader2, MessageSquare, Settings, Trash2, Upload, X } from "lucide-react";
import type { AgentFolders } from "../hooks/useAgentFolders";

export interface FolderBarColors {
  text: string;
  muted: string;
  border: string;
  accent: string;
  accent2: string;
  panelBg: string;
  inputBg: string;
}

interface AgentFolderBarProps {
  af: AgentFolders;
  colors: FolderBarColors;
  /** True while a response is being generated: switching folder/mode is blocked. */
  locked: boolean;
}

export const AgentFolderBar: React.FC<AgentFolderBarProps> = ({ af, colors, locked }) => {
  const { text, muted, border, accent, accent2, panelBg, inputBg } = colors;
  const [manageOpen, setManageOpen] = useState(false);
  const [pathInput, setPathInput] = useState("");
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const agentOn = !!af.selected && af.mode === "agent";
  const statusText = !af.selected
    ? "Plain chat. Pick a folder to let the AI read your files."
    : af.mode === "chat"
    ? "Read-only: the AI can read and search this folder."
    : af.canWrite
    ? "Agent: edits and commands need your approval."
    : "This folder is read-only, so the agent can only read.";

  const submitLink = async () => {
    if (await af.linkPath(pathInput)) setPathInput("");
  };

  return (
    <div className="px-3.5 pt-3 pb-1 flex flex-col gap-1.5 relative">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <label className="flex items-center gap-1.5" style={{ color: muted }}>
          <FolderOpen className="h-3.5 w-3.5" style={{ color: accent }} />
          <span className="sr-only">Folder</span>
          <select
            value={af.selectedId ?? ""}
            onChange={(e) => af.setSelectedId(e.target.value || null)}
            disabled={locked}
            aria-label="Folder the AI can access"
            className="max-w-[190px] rounded-lg px-2 py-1 text-[11px] outline-none cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: inputBg, border: `1px solid ${border}`, color: text }}
          >
            <option value="">No folder (plain chat)</option>
            {af.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.kind === "app" ? "Software (read-only): " : w.kind === "uploaded" ? "Copy: " : ""}
                {w.name}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => setManageOpen((o) => !o)}
          aria-expanded={manageOpen}
          className="flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer font-semibold"
          style={{ border: `1px solid ${border}`, color: text }}
        >
          <Settings className="h-3 w-3" /> Folders...
        </button>

        {af.selected && (
          <div role="group" aria-label="Mode" className="flex p-0.5 rounded-lg" style={{ border: `1px solid ${border}` }}>
            <button
              type="button"
              onClick={() => af.setMode("chat")}
              disabled={locked}
              aria-pressed={af.mode === "chat"}
              title="Read-only: ask questions about your folder"
              className="px-2.5 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
              style={af.mode === "chat" ? { backgroundColor: accent2, color: "#fff" } : { color: muted }}
            >
              <MessageSquare className="h-3 w-3" /> Chat
            </button>
            <button
              type="button"
              onClick={() => af.setMode("agent")}
              disabled={locked}
              aria-pressed={af.mode === "agent"}
              title="Can edit files and run commands, after your approval"
              className="px-2.5 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
              style={af.mode === "agent" ? { backgroundColor: accent, color: "#fff" } : { color: muted }}
            >
              <Bot className="h-3 w-3" /> Agent
            </button>
          </div>
        )}

        <div className="ml-auto flex items-center gap-3">
          {agentOn && af.canWrite && (
            <label className="flex items-center gap-1.5 cursor-pointer" style={{ color: muted }} title="Apply file edits without asking. Commands always ask.">
              <input type="checkbox" checked={af.autoApply} onChange={(e) => af.setAutoApply(e.target.checked)} />
              Auto-apply edits
            </label>
          )}
          <label className="flex items-center gap-1.5 cursor-pointer" style={{ color: muted }} title="Show Markdown / HTML files in the side panel while the AI writes them">
            <input type="checkbox" checked={af.livePreview} onChange={(e) => af.setLivePreview(e.target.checked)} />
            Live preview
          </label>
          {(af.selected || af.tabs.length > 0) && (
            <button
              type="button"
              onClick={() => af.setPanelOpen(!af.panelOpen)}
              aria-pressed={af.panelOpen}
              className="flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer font-semibold"
              style={{ border: `1px solid ${af.panelOpen ? accent : border}`, color: af.panelOpen ? accent : text }}
            >
              <Eye className="h-3 w-3" /> Files &amp; preview{af.tabs.length > 0 ? ` (${af.tabs.length})` : ""}
            </button>
          )}
        </div>
      </div>

      <p className="text-[10.5px]" style={{ color: muted }}>
        {statusText}
      </p>

      {af.banner && (
        <div role="alert" className="px-2.5 py-1.5 rounded-lg text-[11px] flex items-start gap-2" style={{ backgroundColor: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.35)", color: text }}>
          <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-red-500" />
          <span className="flex-1">{af.banner}</span>
          <button type="button" onClick={() => af.setBanner(null)} aria-label="Dismiss message" className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {manageOpen && (
        <div
          role="dialog"
          aria-label="Manage folders"
          className="absolute left-3 bottom-full mb-2 z-30 w-[min(400px,calc(100%-24px))] max-h-[60vh] overflow-y-auto rounded-2xl p-3 flex flex-col gap-3 shadow-2xl"
          style={{ backgroundColor: panelBg, border: `1px solid ${border}`, color: text }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold flex items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5" style={{ color: accent }} /> Give the AI a folder
            </h3>
            <button type="button" onClick={() => setManageOpen(false)} aria-label="Close" className="cursor-pointer" style={{ color: muted }}>
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold" style={{ color: muted }} htmlFor="folder-path">
              Link a folder from this PC
            </label>
            <div className="flex gap-1.5">
              <input
                id="folder-path"
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void submitLink();
                  }
                }}
                placeholder="C:\Projects\my-app  or  /home/me/my-app"
                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg text-xs outline-none"
                style={{ backgroundColor: inputBg, border: `1px solid ${border}`, color: text }}
              />
              <button type="button" onClick={() => void submitLink()} disabled={af.busy || !pathInput.trim()} aria-label="Link folder" className="px-2.5 rounded-lg text-white text-xs font-bold cursor-pointer disabled:opacity-40" style={{ backgroundColor: accent }}>
                {af.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              </button>
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => void af.browseFolder()} disabled={af.busy} className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40" style={{ border: `1px solid ${border}` }}>
                <FolderOpen className="h-3.5 w-3.5" /> Browse...
              </button>
              <button type="button" onClick={() => folderInputRef.current?.click()} disabled={!!af.uploadProgress} className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40" style={{ border: `1px solid ${border}` }}>
                <Upload className="h-3.5 w-3.5" /> Upload copy
              </button>
              <input
                ref={(el) => {
                  folderInputRef.current = el;
                  // non-standard but widely supported directory picker; set via DOM to stay type-safe
                  if (el) {
                    el.setAttribute("webkitdirectory", "");
                    el.setAttribute("directory", "");
                  }
                }}
                type="file"
                className="hidden"
                multiple
                aria-label="Upload a folder"
                onChange={(e) => {
                  void af.uploadFolder(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            {af.uploadProgress && (
              <div className="text-[11px]" style={{ color: muted }} role="status">
                {af.uploadProgress}
              </div>
            )}
            <p className="text-[10.5px] leading-snug" style={{ color: muted }}>
              Link edits your real folder. Upload makes a separate copy the AI can edit safely.
            </p>
          </div>

          <ul className="flex flex-col gap-1" aria-label="Your folders">
            {af.workspaces.map((w) => {
              const active = w.id === af.selectedId;
              return (
                <li key={w.id} className="rounded-lg" style={{ border: `1px solid ${active ? accent : border}` }}>
                  <div className="flex items-center gap-1 px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => !locked && af.setSelectedId(w.id)}
                      aria-pressed={active}
                      className="flex-1 min-w-0 text-left text-xs font-semibold truncate cursor-pointer"
                      title={w.rootPath}
                    >
                      {w.kind === "app" ? "Software: " : w.kind === "uploaded" ? "Copy: " : ""}
                      {w.name}
                      {w.exists === false && <span className="ml-1 text-red-500">(missing)</span>}
                    </button>
                    {w.kind !== "app" && (
                      <button type="button" onClick={() => setSettingsFor(settingsFor === w.id ? null : w.id)} aria-label={`Settings for ${w.name}`} aria-expanded={settingsFor === w.id} className="p-1 cursor-pointer" style={{ color: muted }}>
                        <Settings className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {settingsFor === w.id && w.kind !== "app" && (
                    <div className="px-2 pb-2 flex flex-col gap-1.5 text-[11px]" style={{ borderTop: `1px solid ${border}` }}>
                      <label className="flex items-center gap-2 pt-1.5 cursor-pointer">
                        <input type="checkbox" checked={w.readOnly} onChange={(e) => void af.updateSettings(w.id, { readOnly: e.target.checked })} />
                        Read-only (AI can never change files)
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={w.allowCommands} onChange={(e) => void af.updateSettings(w.id, { allowCommands: e.target.checked })} />
                        Allow commands (tests, builds; each needs approval)
                      </label>
                      <button type="button" onClick={() => void af.removeWorkspace(w)} className="self-start flex items-center gap-1 text-red-500 cursor-pointer">
                        <Trash2 className="h-3 w-3" /> Remove from list
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
            {af.loaded && af.workspaces.length === 0 && (
              <li className="text-xs" style={{ color: muted }}>
                No folders yet. Link or upload one above.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
