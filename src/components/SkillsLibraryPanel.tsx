import React, { useCallback, useEffect, useRef, useState } from "react";
import { FolderOpen, Loader2, Power, RefreshCw, Trash2, Upload, FolderInput } from "lucide-react";

export interface LibrarySkill {
  id: string;
  name: string;
  description: string;
  source: "library" | "linked";
  enabled: boolean;
  files: number;
  fileList: string[];
  sizeBytes: number;
  location: string;
  warnings: string[];
}

interface Colors {
  surface: string;
  subtle: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
}

interface Props {
  colors: Colors;
  headers?: Record<string, string>;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Upload, enable/disable and remove skills. The AI is told about every enabled skill (see server/skillsLibrary.ts). */
export const SkillsLibraryPanel: React.FC<Props> = ({ colors, headers }) => {
  const [skills, setSkills] = useState<LibrarySkill[]>([]);
  const [dir, setDir] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState("");
  const [replaceAsk, setReplaceAsk] = useState<{ message: string; retry: () => Promise<void> } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const folderRef = useRef<HTMLInputElement | null>(null);

  const apply = (data: any) => {
    if (Array.isArray(data?.skills)) setSkills(data.skills);
    if (typeof data?.dir === "string") setDir(data.dir);
  };

  const request = useCallback(
    async (url: string, body?: unknown) => {
      const res = await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json", ...(headers || {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        // not JSON
      }
      return { res, data };
    },
    [headers]
  );

  const refresh = useCallback(async () => {
    try {
      const { res, data } = await request("/api/skills/library");
      if (!res.ok) throw new Error(data?.error || "Could not load the skills folder.");
      apply(data);
    } catch (e: any) {
      setError(e?.message || "Could not load the skills folder.");
    }
  }, [request]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const report = (data: any) => {
    const installed: Array<{ name: string; warnings: string[]; replaced: boolean }> = data?.installed || [];
    if (installed.length > 0) {
      const names = installed.map((i) => i.name).join(", ");
      const warnings = installed.flatMap((i) => i.warnings.map((w) => `${i.name}: ${w}`));
      setNotice(`${installed.some((i) => i.replaced) ? "Updated" : "Installed"}: ${names}.${warnings.length ? " Notes: " + warnings.join(" ") : ""}`);
    }
  };

  /** Runs an upload; on "already installed" it asks the user and can retry with overwrite. */
  const runInstall = async (url: string, makeBody: (overwrite: boolean) => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setReplaceAsk(null);
    try {
      const attempt = async (overwrite: boolean) => {
        const { res, data } = await request(url, await makeBody(overwrite));
        if (res.status === 409) {
          setReplaceAsk({
            message: data?.error || "This skill is already installed.",
            retry: async () => {
              setBusy(true);
              try {
                await attempt(true);
              } finally {
                setBusy(false);
              }
            },
          });
          return;
        }
        if (!res.ok) throw new Error(data?.error || "Install failed.");
        if (data?.cancelled) return;
        apply(data);
        report(data);
        setReplaceAsk(null);
      };
      await attempt(false);
    } catch (e: any) {
      setError(e?.message || "Install failed.");
    } finally {
      setBusy(false);
    }
  };

  const uploadFiles = async (list: File[]) => {
    for (const file of list) {
      if (file.size > 25 * 1024 * 1024) {
        setError(`${file.name} is larger than 25 MB.`);
        return;
      }
      const dataBase64 = await fileToBase64(file);
      await runInstall("/api/skills/upload", async (overwrite) => ({ fileName: file.name, dataBase64, overwrite }));
    }
  };

  const uploadFolder = async (fileList: FileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    if (files.length > 400) {
      setError("This folder has more than 400 files. Pick the skill folder itself, not a big parent folder.");
      return;
    }
    const topFolder = ((files[0] as any).webkitRelativePath || "").split("/")[0] || "";
    const skipped: string[] = [];
    const prepared: Array<{ path: string; dataBase64: string }> = [];
    for (const f of files) {
      const rel = ((f as any).webkitRelativePath as string) || f.name;
      if (/(^|\/)(node_modules|\.git|__MACOSX)(\/|$)/.test(rel) || /(^|\/)\.DS_Store$/.test(rel)) continue;
      if (f.size > MAX_FILE_BYTES) {
        skipped.push(rel);
        continue;
      }
      prepared.push({ path: rel, dataBase64: await fileToBase64(f) });
    }
    await runInstall("/api/skills/upload", async (overwrite) => ({ files: prepared, folderName: topFolder, overwrite }));
    if (skipped.length > 0) setNotice((n) => `${n ? n + " " : ""}Skipped files over 5 MB: ${skipped.slice(0, 5).join(", ")}.`);
  };

  const importFromDisk = async (pathOrEmpty: string) => {
    await runInstall("/api/skills/import-folder", async (overwrite) => ({ directoryPath: pathOrEmpty, overwrite }));
    setFolderPath("");
  };

  const toggle = async (s: LibrarySkill) => {
    setError(null);
    const { res, data } = await request("/api/skills/toggle", { id: s.id, enabled: !s.enabled });
    if (!res.ok) setError(data?.error || "Could not change the skill.");
    else apply(data);
  };

  const remove = async (s: LibrarySkill) => {
    setError(null);
    const { res, data } = await request("/api/skills/remove", { id: s.id });
    if (!res.ok) setError(data?.error || "Could not delete the skill.");
    else {
      apply(data);
      setNotice(`Deleted: ${s.name}.`);
    }
  };

  const enabledCount = skills.filter((s) => s.enabled).length;

  return (
    <div
      className="space-y-4"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dropped = Array.from(e.dataTransfer.files) as File[];
        if (dropped.length > 0) uploadFiles(dropped);
      }}
    >
      <div className="text-xs leading-relaxed" style={{ color: colors.muted }}>
        Skills are folders with a <code className="font-mono font-bold">SKILL.md</code> (it starts with <code className="font-mono">name:</code> and{" "}
        <code className="font-mono">description:</code>) plus optional templates or scripts. The AI is told which skills are on; it loads the full
        instructions only when your request matches, like on the Claude website. Works in Chat and in the Agent Workbench.
      </div>

      <div
        className="rounded-2xl border border-dashed p-4 space-y-3"
        style={{ borderColor: dragOver ? colors.accent : colors.border, backgroundColor: colors.subtle }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            style={{ backgroundColor: colors.accent }}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>Upload .zip / .skill / .skills / .md</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => folderRef.current?.click()}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            style={{ borderColor: colors.border, color: colors.text }}
          >
            <FolderInput className="h-3.5 w-3.5" />
            <span>Upload skill folder</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => importFromDisk("")}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            style={{ borderColor: colors.border, color: colors.text }}
            title="Open the system folder dialog and copy a skill folder from your PC"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Import from PC folder...</span>
          </button>
          <button
            type="button"
            onClick={refresh}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5"
            style={{ borderColor: colors.border, color: colors.text }}
            title="Look at the skills folder again (after you copied a skill into it yourself)"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={folderPath}
            onChange={(e) => setFolderPath(e.target.value)}
            placeholder="or paste a folder path, e.g. C:\Users\me\skills\my-skill"
            className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border text-[11px] font-mono bg-transparent focus:outline-none"
            style={{ borderColor: colors.border, color: colors.text }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && folderPath.trim()) importFromDisk(folderPath.trim());
            }}
          />
          <button
            type="button"
            disabled={busy || !folderPath.trim()}
            onClick={() => importFromDisk(folderPath.trim())}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-45"
            style={{ borderColor: colors.border, color: colors.text }}
          >
            Import
          </button>
        </div>
        <p className="text-[10px]" style={{ color: colors.muted }}>
          You can also drop a .zip here, or copy skill folders straight into the skills folder and press Refresh.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,.skill,.skills,.md,.markdown"
          multiple
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []) as File[];
            e.target.value = "";
            if (picked.length > 0) uploadFiles(picked);
          }}
        />
        <input
          ref={folderRef}
          type="file"
          className="hidden"
          {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
          multiple
          onChange={(e) => {
            const list = e.target.files;
            if (list && list.length > 0) uploadFolder(list);
            e.target.value = "";
          }}
        />
      </div>

      {replaceAsk && (
        <div
          className="rounded-xl border p-3 text-xs flex flex-wrap items-center gap-2"
          style={{ borderColor: colors.accent, backgroundColor: colors.subtle, color: colors.text }}
          role="alert"
        >
          <span className="flex-1 min-w-[200px]">{replaceAsk.message}</span>
          <button
            type="button"
            onClick={() => replaceAsk.retry()}
            className="px-3 py-1 rounded-lg text-xs font-bold text-white cursor-pointer"
            style={{ backgroundColor: colors.accent }}
          >
            Replace it
          </button>
          <button
            type="button"
            onClick={() => setReplaceAsk(null)}
            className="px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer"
            style={{ borderColor: colors.border }}
          >
            Keep old one
          </button>
        </div>
      )}
      {error && (
        <p className="text-xs font-bold text-red-400" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-xs font-bold text-emerald-500" role="status">
          {notice}
        </p>
      )}

      <div className="flex items-center justify-between text-[11px] font-mono" style={{ color: colors.muted }}>
        <span>
          {skills.length} skill{skills.length === 1 ? "" : "s"}, {enabledCount} on
        </span>
        <span className="truncate ml-3" title={dir}>
          Skills folder: {dir || "..."}
        </span>
      </div>

      {skills.length === 0 ? (
        <div className="text-center text-xs py-8 rounded-2xl border" style={{ borderColor: colors.border, color: colors.muted }}>
          No skills yet. Upload a .zip or folder above.
        </div>
      ) : (
        <ul className="space-y-2">
          {skills.map((s) => (
            <li key={s.id} className="rounded-2xl border p-3" style={{ borderColor: colors.border, backgroundColor: colors.subtle, opacity: s.enabled ? 1 : 0.65 }}>
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setExpanded(expanded === s.id ? null : s.id)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                  aria-expanded={expanded === s.id}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold" style={{ color: colors.text }}>
                      {s.name}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md border font-bold" style={{ borderColor: colors.border, color: colors.muted }}>
                      {s.source === "library" ? "skills folder" : "linked folder"}
                    </span>
                    {s.files > 1 && (
                      <span className="text-[10px]" style={{ color: colors.muted }}>
                        {s.files} files, {formatBytes(s.sizeBytes)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: colors.muted }}>
                    {s.description}
                  </p>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggle(s)}
                    aria-pressed={s.enabled}
                    aria-label={s.enabled ? `Turn ${s.name} off` : `Turn ${s.name} on`}
                    title={s.enabled ? "On: the AI can use this skill. Click to turn off." : "Off. Click to turn on."}
                    className="px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer flex items-center gap-1"
                    style={{
                      borderColor: s.enabled ? colors.accent : colors.border,
                      color: s.enabled ? colors.accent : colors.muted,
                    }}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{s.enabled ? "On" : "Off"}</span>
                  </button>
                  {s.source === "library" && (
                    <button
                      type="button"
                      onClick={() => remove(s)}
                      aria-label={`Delete ${s.name}`}
                      title="Delete this skill from the skills folder"
                      className="p-1.5 rounded-lg border cursor-pointer hover:text-red-400"
                      style={{ borderColor: colors.border, color: colors.muted }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {expanded === s.id && (
                <div className="mt-2 pt-2 border-t text-[11px] font-mono space-y-1" style={{ borderColor: colors.border, color: colors.muted }}>
                  <div className="truncate" title={s.location}>
                    Location: {s.location}
                  </div>
                  {s.fileList.length > 0 && <div>Files: {s.fileList.join(", ")}</div>}
                  {s.warnings.map((w, i) => (
                    <div key={i} className="text-amber-500">
                      Note: {w}
                    </div>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
