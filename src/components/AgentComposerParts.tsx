import React, { useState } from "react";
import { AlertTriangle, Check, ChevronDown, Eye, FileText, Folder, FolderOpen, Link2, Loader2, Paperclip, Plus, ShieldCheck, Undo2, X } from "lucide-react";
import type { AgentFolders } from "../hooks/useAgentFolders";
import type { FolderChip, RefChip, UrlChip } from "../hooks/useComposerReferences";
import type { MessageRef } from "../lib/agentSession";

export interface PartColors {
  text: string;
  muted: string;
  border: string;
  accent: string;
  accent2: string;
  panelBg: string;
  inputBg: string;
  codeBg: string;
}

const popover = "absolute z-30 rounded-2xl shadow-2xl p-1.5 text-xs";

// ---------------------------------------------------------------------------------------------------------------------
// Chips for pasted folders and links
// ---------------------------------------------------------------------------------------------------------------------

interface ReferenceChipsProps {
  chips: RefChip[];
  colors: PartColors;
  mode: "chat" | "agent";
  onAccept: (chip: FolderChip) => void;
  onDismiss: (id: string) => void;
  onAllowEdits: () => void;
}

export const ReferenceChips: React.FC<ReferenceChipsProps> = ({ chips, colors, mode, onAccept, onDismiss, onAllowEdits }) => {
  if (chips.length === 0) return null;
  const { text, muted, border, accent, inputBg } = colors;
  const btn = "px-2 py-0.5 rounded-md font-semibold cursor-pointer";

  return (
    <div className="px-3.5 pt-3 flex flex-wrap gap-1.5" aria-label="Attached folders and links">
      {chips.map((c) => {
        const common = { backgroundColor: inputBg, border: `1px solid ${c.kind !== "url" && c.state === "blocked" ? "rgba(239,68,68,0.6)" : border}`, color: text };
        if (c.kind === "url") {
          const u: UrlChip = c;
          return (
            <span key={c.id} className="inline-flex items-center gap-1.5 max-w-full pl-2 pr-1 py-1 rounded-lg text-[11px]" style={common} title={u.url}>
              {u.state === "loading" ? <Loader2 className="h-3 w-3 animate-spin shrink-0" /> : u.state === "ready" ? <Link2 className="h-3 w-3 shrink-0" style={{ color: accent }} /> : <AlertTriangle className="h-3 w-3 shrink-0 text-amber-500" />}
              <span className="truncate max-w-[220px]">{u.title || u.host}</span>
              <span style={{ color: muted }}>{u.state === "loading" ? "fetching..." : u.state === "ready" ? "attached as context" : u.error}</span>
              <button type="button" onClick={() => onDismiss(u.id)} aria-label={`Remove link ${u.host}`} className="p-0.5 cursor-pointer" style={{ color: muted }}>
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        }
        const f: FolderChip = c;
        return (
          <span key={f.id} className="inline-flex flex-wrap items-center gap-1.5 max-w-full pl-2 pr-1 py-1 rounded-lg text-[11px]" style={common} title={f.folder}>
            {f.state === "linking" ? <Loader2 className="h-3 w-3 animate-spin shrink-0" /> : f.state === "blocked" ? <AlertTriangle className="h-3 w-3 shrink-0 text-red-500" /> : f.kind === "file" ? <FileText className="h-3 w-3 shrink-0" style={{ color: accent }} /> : <FolderOpen className="h-3 w-3 shrink-0" style={{ color: accent }} />}
            <span className="truncate max-w-[220px] font-semibold">{f.kind === "file" ? f.file || f.name : f.name}</span>
            {f.state === "linking" && <span style={{ color: muted }}>linking...</span>}
            {f.state === "linked" && (
              <>
                <span style={{ color: muted }}>{f.kind === "file" ? `linked folder ${f.folder.split(/[\\/]/).pop()}` : "linked"} · {mode === "agent" ? "can edit (asks first)" : "read-only"}</span>
                {mode === "chat" && (
                  <button type="button" onClick={onAllowEdits} className={btn} style={{ border: `1px solid ${border}`, color: accent }}>
                    Allow edits
                  </button>
                )}
              </>
            )}
            {f.state === "available" && (
              <button type="button" onClick={() => onAccept(f)} className={btn} style={{ backgroundColor: accent, color: "#fff" }}>
                {f.workspaceId ? "Switch to this folder" : f.kind === "file" ? `Use folder ${f.folder.split(/[\\/]/).pop()}` : "Use as working folder"}
              </button>
            )}
            {f.state === "blocked" && <span className="text-red-500">{f.blocked}</span>}
            <button type="button" onClick={() => onDismiss(f.id)} aria-label={`Dismiss ${f.name}`} className="p-0.5 cursor-pointer" style={{ color: muted }}>
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}
    </div>
  );
};

/** Small chips under a sent user message (links and folders that were attached). */
export const MessageRefChips: React.FC<{ refs: MessageRef[]; color: string; border: string }> = ({ refs, color, border }) => {
  if (!refs || refs.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5 justify-end">
      {refs.map((r, i) => (
        <span key={`${r.type}-${i}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px]" style={{ border: `1px solid ${border}`, color }} title={r.url || r.label}>
          {r.type === "url" ? <Link2 className="h-3 w-3" /> : r.type === "file" ? <FileText className="h-3 w-3" /> : <FolderOpen className="h-3 w-3" />}
          <span className="truncate max-w-[180px]">{r.label}</span>
        </span>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------------------
// "+" menu
// ---------------------------------------------------------------------------------------------------------------------

interface PlusMenuProps {
  colors: PartColors;
  disabled?: boolean;
  onAttach: () => void;
  onAddFolder: () => void;
  onPasteHint: () => void;
}

export const PlusMenu: React.FC<PlusMenuProps> = ({ colors, disabled, onAttach, onAddFolder, onPasteHint }) => {
  const [open, setOpen] = useState(false);
  const item = "w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left cursor-pointer hover:opacity-80";
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        aria-label="Add to message"
        aria-expanded={open}
        title="Attach a file, add a folder or a link"
        className="h-8 w-8 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-50"
        style={{ border: `1px solid ${colors.border}`, color: colors.text }}
      >
        <Plus className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className={`${popover} left-0 bottom-full mb-2 w-72`} style={{ backgroundColor: colors.panelBg, border: `1px solid ${colors.border}`, color: colors.text }}>
          <button type="button" role="menuitem" onClick={run(onAttach)} className={item}>
            <Paperclip className="h-4 w-4 mt-0.5 shrink-0" style={{ color: colors.accent }} />
            <span>
              <b className="block text-xs">Attach a file or image</b>
              <span style={{ color: colors.muted }}>Text, Markdown, PDF, Word or a picture</span>
            </span>
          </button>
          <button type="button" role="menuitem" onClick={run(onAddFolder)} className={item}>
            <FolderOpen className="h-4 w-4 mt-0.5 shrink-0" style={{ color: colors.accent }} />
            <span>
              <b className="block text-xs">Add a folder</b>
              <span style={{ color: colors.muted }}>Pick, paste a path, or upload a copy</span>
            </span>
          </button>
          <button type="button" role="menuitem" onClick={run(onPasteHint)} className={item}>
            <Link2 className="h-4 w-4 mt-0.5 shrink-0" style={{ color: colors.accent }} />
            <span>
              <b className="block text-xs">Paste a link or folder path</b>
              <span style={{ color: colors.muted }}>Just paste it in the box: pages are read, folders are linked</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------------------
// Permissions shield
// ---------------------------------------------------------------------------------------------------------------------

interface PermissionsButtonProps {
  af: AgentFolders;
  colors: PartColors;
  locked: boolean;
}

export const PermissionsButton: React.FC<PermissionsButtonProps> = ({ af, colors, locked }) => {
  const [open, setOpen] = useState(false);
  const { text, muted, border, accent, panelBg } = colors;
  const sel = af.selected;
  const level: "none" | "read" | "ask" | "auto" = !sel ? "none" : af.mode === "chat" ? "read" : af.autoApply ? "auto" : "ask";
  const canEdit = !!sel && sel.kind !== "app" && !sel.readOnly;

  const choose = (v: "read" | "ask" | "auto") => {
    if (v === "read") af.setMode("chat");
    else {
      af.setMode("agent");
      af.setAutoApply(v === "auto");
    }
  };

  const options: Array<{ id: "read" | "ask" | "auto"; title: string; desc: string; needsEdit: boolean }> = [
    { id: "read", title: "Read-only", desc: "The AI can read and search the folder. It cannot change anything.", needsEdit: false },
    { id: "ask", title: "Ask before changes", desc: "The AI proposes edits and you approve each one first.", needsEdit: true },
    { id: "auto", title: "Auto-apply file edits", desc: "File edits are applied without asking (you can undo). Commands still ask.", needsEdit: true },
  ];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Permissions for this chat"
        aria-expanded={open}
        title="Permissions for this chat"
        className="h-8 w-8 rounded-full flex items-center justify-center cursor-pointer"
        style={{ border: `1px solid ${level === "ask" || level === "auto" ? accent : border}`, color: level === "ask" || level === "auto" ? accent : text }}
      >
        <ShieldCheck className="h-4 w-4" />
      </button>
      {open && (
        <div role="dialog" aria-label="Permissions" className={`${popover} left-0 bottom-full mb-2 w-80 p-3 flex flex-col gap-2`} style={{ backgroundColor: panelBg, border: `1px solid ${border}`, color: text }}>
          <div className="flex items-center justify-between">
            <b className="text-xs">Permissions for this chat</b>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="cursor-pointer" style={{ color: muted }}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {!sel ? (
            <p className="leading-relaxed" style={{ color: muted }}>
              No folder yet. Paste a folder path in the message box, or use + then "Add a folder". New folders start read-only.
            </p>
          ) : (
            <>
              <p className="truncate" style={{ color: muted }} title={sel.rootPath}>
                Folder: <b style={{ color: text }}>{sel.name}</b>
              </p>
              {options.map((o) => {
                const disabled = locked || (o.needsEdit && !canEdit);
                const active = level === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    onClick={() => choose(o.id)}
                    className="w-full text-left rounded-xl px-2.5 py-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ border: `1px solid ${active ? accent : border}`, backgroundColor: active ? "rgba(127,127,127,0.10)" : "transparent" }}
                  >
                    <span className="flex items-center gap-1.5 font-bold">
                      {active && <Check className="h-3 w-3" style={{ color: accent }} />} {o.title}
                    </span>
                    <span className="block mt-0.5" style={{ color: muted }}>{o.desc}</span>
                  </button>
                );
              })}
              {sel.kind !== "app" && sel.readOnly && (
                <p className="flex items-center gap-2" style={{ color: muted }}>
                  This folder is locked read-only.
                  <button type="button" onClick={() => void af.updateSettings(sel.id, { readOnly: false })} className="font-semibold cursor-pointer" style={{ color: accent }}>
                    Unlock
                  </button>
                </p>
              )}
              {sel.kind === "app" && <p style={{ color: muted }}>The software's own source is always read-only.</p>}
              {sel.kind !== "app" && (
                <label className="flex items-start gap-2 cursor-pointer pt-1" style={{ borderTop: `1px solid ${border}` }}>
                  <input type="checkbox" className="mt-0.5" checked={sel.allowCommands} onChange={(e) => void af.updateSettings(sel.id, { allowCommands: e.target.checked })} />
                  <span>
                    <b className="block">Allow shell commands</b>
                    <span style={{ color: muted }}>Tests, builds, git. Every command still asks first. Applies to this folder.</span>
                  </span>
                </label>
              )}
            </>
          )}
          <p className="text-[10.5px] leading-snug" style={{ color: muted }}>
            Secrets such as .env files and private keys can never be read. Every file change can be undone.
          </p>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------------------
// "@" mention menu
// ---------------------------------------------------------------------------------------------------------------------

export interface MentionItem {
  path: string;
  type: "dir" | "file" | "symlink";
}

export const MentionMenu: React.FC<{ items: MentionItem[]; index: number; colors: PartColors; onPick: (item: MentionItem) => void }> = ({ items, index, colors, onPick }) => {
  if (items.length === 0) return null;
  return (
    <div role="listbox" aria-label="Files to mention" className={`${popover} left-3 bottom-full mb-2 w-[min(520px,calc(100%-24px))] max-h-64 overflow-y-auto p-1`} style={{ backgroundColor: colors.panelBg, border: `1px solid ${colors.border}`, color: colors.text }}>
      {items.map((it, i) => (
        <button
          key={it.path}
          type="button"
          role="option"
          aria-selected={i === index}
          // mouse down (not click) so the textarea keeps focus
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(it);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left cursor-pointer"
          style={{ backgroundColor: i === index ? "rgba(127,127,127,0.18)" : "transparent" }}
        >
          {it.type === "dir" ? <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: colors.accent2 }} /> : <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: colors.muted }} />}
          <span className="truncate">
            <b>{it.path.split("/").pop()}</b>
            <span className="ml-2" style={{ color: colors.muted }}>{it.path.includes("/") ? it.path.slice(0, it.path.lastIndexOf("/")) : ""}</span>
          </span>
        </button>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------------------
// Review pill (like VS Code's "N files changed")
// ---------------------------------------------------------------------------------------------------------------------

export interface ReviewChange {
  messageId: string;
  changeId: string;
  path: string;
  tool: string;
  summary: string;
  added: number;
  removed: number;
  undoable: boolean;
}

interface ReviewPillProps {
  changes: ReviewChange[];
  colors: PartColors;
  busy: boolean;
  onUndo: (change: ReviewChange) => void;
  onUndoAll: () => void;
  onOpen: (path: string) => void;
  onKeep: () => void;
}

export const ReviewPill: React.FC<ReviewPillProps> = ({ changes, colors, busy, onUndo, onUndoAll, onOpen, onKeep }) => {
  const [open, setOpen] = useState(false);
  if (changes.length === 0) return null;
  const files = new Set(changes.map((c) => c.path));
  const added = changes.reduce((n, c) => n + c.added, 0);
  const removed = changes.reduce((n, c) => n + c.removed, 0);
  const { text, muted, border, accent, panelBg } = colors;
  const undoable = changes.filter((c) => c.undoable);

  return (
    <div className="relative mb-2">
      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl text-xs" style={{ backgroundColor: panelBg, border: `1px solid ${border}`, color: text }}>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1.5 font-semibold cursor-pointer">
          <Eye className="h-3.5 w-3.5" style={{ color: accent }} />
          {files.size} file{files.size === 1 ? "" : "s"} changed
          <span className="text-green-500">+{added}</span>
          <span className="text-red-500">-{removed}</span>
          <ChevronDown className="h-3 w-3" style={{ color: muted, transform: open ? "rotate(180deg)" : undefined }} />
        </button>
        <span className="ml-auto flex items-center gap-3">
          {undoable.length > 0 && (
            <button type="button" onClick={onUndoAll} disabled={busy} className="flex items-center gap-1 font-semibold cursor-pointer disabled:opacity-50" style={{ color: accent }}>
              <Undo2 className="h-3 w-3" /> Undo all
            </button>
          )}
          <button type="button" onClick={onKeep} className="font-semibold cursor-pointer" style={{ color: muted }} title="Keep the changes and hide this bar">
            Keep
          </button>
        </span>
      </div>
      {open && (
        <div className={`${popover} left-0 right-0 bottom-full mb-2 max-h-72 overflow-y-auto`} style={{ backgroundColor: panelBg, border: `1px solid ${border}`, color: text }}>
          {changes.map((c) => (
            <div key={c.changeId} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg">
              <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: muted }} />
              <button type="button" onClick={() => onOpen(c.path)} className="min-w-0 flex-1 truncate text-left cursor-pointer hover:underline" title={c.summary}>
                {c.path}
              </button>
              <span className="text-green-500">+{c.added}</span>
              <span className="text-red-500">-{c.removed}</span>
              {c.undoable && (
                <button type="button" onClick={() => onUndo(c)} disabled={busy} aria-label={`Undo ${c.summary}`} className="p-1 cursor-pointer disabled:opacity-50" style={{ color: accent }}>
                  <Undo2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
