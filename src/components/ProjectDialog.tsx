import React, { useEffect, useRef, useState } from "react";
import { ChevronRight, FolderOpen, Link2, Loader2, Upload, X } from "lucide-react";
import type { AgentFolders } from "../hooks/useAgentFolders";
import { useEscapeToClose } from "../lib/a11y";
import type { PartColors } from "./AgentComposerParts";

export interface ProjectFormValue {
  name: string;
  instruction: string;
  workspaceId: string | null;
  allowCoding: boolean;
}

interface ProjectDialogProps {
  open: boolean;
  title: string;
  submitLabel: string;
  initial?: ProjectFormValue | null;
  af: AgentFolders;
  colors: PartColors;
  onClose: () => void;
  onSubmit: (value: ProjectFormValue) => void;
}

/**
 * Like Bionic's "Create new project": a project is a name, an optional working folder, and whether the AI may
 * change files in it. Chats started in the project inherit the folder.
 */
export const ProjectDialog: React.FC<ProjectDialogProps> = ({ open, title, submitLabel, initial, af, colors, onClose, onSubmit }) => {
  const { text, muted, border, accent, panelBg, inputBg } = colors;
  const [name, setName] = useState("");
  const [instruction, setInstruction] = useState("");
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [allowCoding, setAllowCoding] = useState(true);
  const [chooser, setChooser] = useState(false);
  const [pathInput, setPathInput] = useState("");
  const uploadRef = useRef<HTMLInputElement | null>(null);

  useEscapeToClose(open, onClose);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setInstruction(initial?.instruction ?? "");
    setWorkspaceId(initial?.workspaceId ?? null);
    setAllowCoding(initial ? initial.allowCoding : true);
    setChooser(false);
    setPathInput("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const chosen = af.workspaces.find((w) => w.id === workspaceId) || null;
  const canSubmit = name.trim().length > 0;

  const submit = () => {
    if (!canSubmit) return;
    onSubmit({ name: name.trim(), instruction: instruction.trim(), workspaceId, allowCoding: !!workspaceId && allowCoding });
  };

  const linkTyped = async () => {
    const ws = await af.linkPath(pathInput, false);
    if (ws) {
      setWorkspaceId(ws.id);
      setPathInput("");
      setChooser(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" onMouseDown={onClose}>
      <div className="w-full max-w-md rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto" style={{ backgroundColor: panelBg, border: `1px solid ${border}`, color: text }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5" style={{ borderBottom: `1px solid ${border}` }}>
          <h2 className="text-sm font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer" style={{ color: muted }}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="project-name" className="text-xs font-semibold">Project name</label>
            <input
              id="project-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="Project name"
              className="px-3 py-2 rounded-lg text-sm outline-none"
              style={{ backgroundColor: inputBg, border: `1px solid ${border}`, color: text }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">
              Working folder <span style={{ color: muted, fontWeight: 400 }}>(optional)</span>
            </span>
            <button
              type="button"
              onClick={() => setChooser((c) => !c)}
              aria-expanded={chooser}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left cursor-pointer"
              style={{ backgroundColor: inputBg, border: `1px solid ${border}`, color: chosen ? text : muted }}
            >
              <FolderOpen className="h-4 w-4 shrink-0" style={{ color: chosen ? accent : muted }} />
              <span className="flex-1 truncate" title={chosen?.rootPath}>{chosen ? chosen.name : "Choose a folder"}</span>
              <ChevronRight className="h-4 w-4 shrink-0" style={{ color: muted, transform: chooser ? "rotate(90deg)" : undefined }} />
            </button>

            {chooser && (
              <div className="rounded-lg p-2 flex flex-col gap-2" style={{ border: `1px solid ${border}` }}>
                <div className="flex gap-1.5">
                  <input
                    value={pathInput}
                    onChange={(e) => setPathInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void linkTyped();
                      }
                    }}
                    aria-label="Folder path"
                    placeholder="Paste a path: C:\Projects\my-app or /home/me/my-app"
                    className="flex-1 min-w-0 px-2 py-1.5 rounded-md text-xs outline-none"
                    style={{ backgroundColor: inputBg, border: `1px solid ${border}`, color: text }}
                  />
                  <button type="button" onClick={() => void linkTyped()} disabled={af.busy || !pathInput.trim()} aria-label="Use this path" className="px-2.5 rounded-md text-white text-xs font-bold cursor-pointer disabled:opacity-40" style={{ backgroundColor: accent }}>
                    {af.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const ws = await af.browseFolder(false);
                      if (ws) {
                        setWorkspaceId(ws.id);
                        setChooser(false);
                      }
                    }}
                    disabled={af.busy}
                    className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-40"
                    style={{ border: `1px solid ${border}` }}
                  >
                    <FolderOpen className="h-3.5 w-3.5" /> Browse...
                  </button>
                  <button type="button" onClick={() => uploadRef.current?.click()} disabled={!!af.uploadProgress} className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-40" style={{ border: `1px solid ${border}` }}>
                    <Upload className="h-3.5 w-3.5" /> Upload copy
                  </button>
                  <input
                    ref={(el) => {
                      uploadRef.current = el;
                      if (el) {
                        el.setAttribute("webkitdirectory", "");
                        el.setAttribute("directory", "");
                      }
                    }}
                    type="file"
                    className="hidden"
                    multiple
                    aria-label="Upload a folder"
                    onChange={async (e) => {
                      const ws = await af.uploadFolder(e.target.files, false);
                      e.target.value = "";
                      if (ws) {
                        setWorkspaceId(ws.id);
                        setChooser(false);
                      }
                    }}
                  />
                </div>
                {af.uploadProgress && <div className="text-[11px]" style={{ color: muted }} role="status">{af.uploadProgress}</div>}
                {af.workspaces.filter((w) => w.kind !== "app").length > 0 && (
                  <ul className="flex flex-col gap-1 max-h-36 overflow-y-auto" aria-label="Folders you linked before">
                    {af.workspaces.filter((w) => w.kind !== "app").map((w) => (
                      <li key={w.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setWorkspaceId(w.id);
                            setChooser(false);
                          }}
                          className="w-full text-left px-2 py-1.5 rounded-md text-xs cursor-pointer truncate"
                          style={{ border: `1px solid ${w.id === workspaceId ? accent : border}` }}
                          title={w.rootPath}
                        >
                          {w.kind === "uploaded" ? "Copy: " : ""}
                          {w.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {af.banner && <div role="alert" className="text-[11px] text-red-500">{af.banner}</div>}
              </div>
            )}
            {chosen && (
              <button type="button" onClick={() => setWorkspaceId(null)} className="self-start text-[11px] cursor-pointer" style={{ color: muted }}>
                Remove folder
              </button>
            )}
          </div>

          {chosen && (
            <label className="flex items-start gap-2.5 rounded-xl px-3 py-2.5 cursor-pointer" style={{ backgroundColor: "rgba(59,130,246,0.10)", border: "1px solid rgba(59,130,246,0.35)" }}>
              <input type="checkbox" className="mt-0.5" checked={allowCoding} onChange={(e) => setAllowCoding(e.target.checked)} />
              <span className="text-xs leading-snug">
                <b className="block" style={{ color: "#60a5fa" }}>Allow coding in this project</b>
                <span style={{ color: muted }}>
                  Chats can create and edit files here. You approve every change and can undo it. Running commands is a separate switch under the shield.
                </span>
              </span>
            </label>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="project-instruction" className="text-xs font-semibold">
              Instructions <span style={{ color: muted, fontWeight: 400 }}>(optional)</span>
            </label>
            <textarea
              id="project-instruction"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              rows={3}
              placeholder="Rules the AI should follow in every chat of this project"
              className="px-3 py-2 rounded-lg text-xs outline-none resize-none"
              style={{ backgroundColor: inputBg, border: `1px solid ${border}`, color: text }}
            />
          </div>

          <p className="text-[11px] leading-snug" style={{ color: muted }}>
            Tip: in any chat you can also just paste a folder path or a link. Folders are linked read-only and pages are read for you.
          </p>
        </div>

        <div className="flex justify-end gap-2 px-5 py-3.5" style={{ borderTop: `1px solid ${border}` }}>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer" style={{ border: `1px solid ${border}` }}>
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={!canSubmit} className="px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-40" style={{ backgroundColor: accent }}>
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
