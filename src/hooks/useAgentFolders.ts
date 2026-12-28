import { useCallback, useEffect, useRef, useState } from "react";
import { readApiError } from "../lib/api";
import { isRenderable } from "../lib/previewPaths";
import type { StreamingDraft } from "../lib/agentLoop";
import type { TreeEntry, WorkspaceInfo } from "../lib/agentSession";
import type { PreviewTab, PreviewView } from "../components/PreviewPanel";

export type AgentMode = "chat" | "agent";

const LS_SELECTED = "sas_agent_selected_ws";
const LS_MODE = "sas_agent_mode";
const LS_AUTO = "sas_agent_auto_apply";
const LS_LIVE = "sas_agent_live_preview";

const IGNORED_UPLOAD_DIRS = new Set(["node_modules", ".git", "dist", "build", "release", "out", ".next", "coverage", "__pycache__", ".venv", "venv", "target", ".idea", ".cache"]);

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage full / unavailable
  }
}

export async function agentApi<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", "x-standalone-mode": "true", ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error(await readApiError(res, "Request failed."));
  return (await res.json()) as T;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error(`Could not read ${file.name}`));
    r.onload = () => {
      const s = String(r.result || "");
      resolve(s.slice(s.indexOf(",") + 1));
    };
    r.readAsDataURL(file);
  });
}

/**
 * Everything about linked folders for the unified AI workspace: which folder/mode is active, the file tree,
 * the change history (undo) and the live-preview tabs.
 */
export function useAgentFolders() {
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [loaded, setLoaded] = useState(false);
  // null = no folder: plain chat
  const [selectedId, setSelectedIdState] = useState<string | null>(() => safeGet(LS_SELECTED) || null);
  const [mode, setModeState] = useState<AgentMode>(() => (safeGet(LS_MODE) === "agent" ? "agent" : "chat"));
  // Self-working by default: file edits are applied without asking (every change can be undone, commands still ask).
  const [autoApply, setAutoApply] = useState<boolean>(() => safeGet(LS_AUTO) !== "0");
  const [livePreview, setLivePreview] = useState<boolean>(() => safeGet(LS_LIVE) !== "0");
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);

  const [branch, setBranch] = useState<string | null>(null);
  const [tree, setTree] = useState<Record<string, TreeEntry[]>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [changes, setChanges] = useState<Array<{ id: string; ts: number; summary: string; undoable: boolean; undone?: boolean }>>([]);

  const [tabs, setTabs] = useState<PreviewTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [nonce, setNonce] = useState(0);

  const tabsRef = useRef<PreviewTab[]>([]);
  tabsRef.current = tabs;
  const livePreviewRef = useRef(livePreview);
  livePreviewRef.current = livePreview;
  const autoApplyRef = useRef(autoApply);
  autoApplyRef.current = autoApply;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const selected = workspaces.find((w) => w.id === selectedId) || null;
  const canWrite = !!selected && !selected.readOnly && selected.kind !== "app";

  const setSelectedId = useCallback((id: string | null) => {
    setSelectedIdState(id);
    safeSet(LS_SELECTED, id ?? "");
  }, []);
  const setMode = useCallback((m: AgentMode) => {
    setModeState(m);
    safeSet(LS_MODE, m);
  }, []);
  useEffect(() => safeSet(LS_AUTO, autoApply ? "1" : "0"), [autoApply]);
  useEffect(() => safeSet(LS_LIVE, livePreview ? "1" : "0"), [livePreview]);

  // ---- folders ---------------------------------------------------------------------------------------------------

  const refreshWorkspaces = useCallback(async () => {
    try {
      const data = await agentApi<{ workspaces: WorkspaceInfo[] }>("/api/workspaces");
      setWorkspaces(data.workspaces);
      setLoaded(true);
      return data.workspaces;
    } catch (e: any) {
      setBanner(e?.message || "Could not load folders.");
      setLoaded(true);
      return [] as WorkspaceInfo[];
    }
  }, []);

  useEffect(() => {
    void refreshWorkspaces().then((list) => {
      // a folder that no longer exists must not stay selected
      setSelectedIdState((cur) => (cur && !list.some((w) => w.id === cur) ? null : cur));
    });
  }, [refreshWorkspaces]);

  const loadTree = useCallback(async (wsId: string, rel: string) => {
    try {
      const data = await agentApi<{ entries: TreeEntry[]; branch?: string | null }>(`/api/workspaces/${wsId}/tree?path=${encodeURIComponent(rel)}`);
      setTree((t) => ({ ...t, [`${wsId}:${rel}`]: data.entries }));
      if (rel === "." && data.branch !== undefined) setBranch(data.branch);
    } catch (e: any) {
      setBanner(e?.message || "Could not read the folder.");
    }
  }, []);

  const refreshChanges = useCallback(async (wsId: string) => {
    try {
      const data = await agentApi<{ changes: any[] }>(`/api/workspaces/${wsId}/changes`);
      setChanges(data.changes);
    } catch {
      setChanges([]);
    }
  }, []);

  // switching folder: reload tree and changes, close previews of the old folder
  // only a folder the server still knows is read, so a deleted one raises no error
  const selectedExists = workspaces.some((w) => w.id === selectedId);
  useEffect(() => {
    setTree({});
    setExpanded({});
    setTabs([]);
    setActiveTabId(null);
    setChanges([]);
    setBranch(null);
    if (!selectedId || !selectedExists) return;
    void loadTree(selectedId, ".");
    void refreshChanges(selectedId);
  }, [selectedId, selectedExists, loadTree, refreshChanges]);

  /** Links a folder. `select: false` links it without making it this conversation's folder (used by the project dialog). */
  const linkPath = async (pathInput: string, select = true): Promise<WorkspaceInfo | null> => {
    const p = pathInput.trim();
    if (!p) return null;
    setBusy(true);
    setBanner(null);
    try {
      const data = await agentApi<{ workspace: WorkspaceInfo }>("/api/workspaces/link", { method: "POST", body: JSON.stringify({ path: p }) });
      await refreshWorkspaces();
      if (select) setSelectedId(data.workspace.id);
      return data.workspace;
    } catch (e: any) {
      setBanner(e?.message || "Could not link that folder.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const browseFolder = async (select = true): Promise<WorkspaceInfo | null> => {
    setBusy(true);
    setBanner(null);
    try {
      const data = await agentApi<{ cancelled?: boolean; workspace?: WorkspaceInfo }>("/api/workspaces/pick-folder", { method: "POST", body: "{}" });
      if (data.workspace) {
        await refreshWorkspaces();
        if (select) setSelectedId(data.workspace.id);
        return data.workspace;
      }
      return null;
    } catch (e: any) {
      setBanner(e?.message || "The folder dialog could not be opened. Paste the folder path instead.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const uploadFolder = async (fileList: FileList | null, select = true): Promise<WorkspaceInfo | null> => {
    if (!fileList || fileList.length === 0) return null;
    const all = Array.from(fileList);
    if (all.length > 5000) {
      setBanner(`That folder has ${all.length} files (limit 5000). Link it by path instead, or upload a smaller folder.`);
      return null;
    }
    setBanner(null);
    try {
      const rootName = (all[0] as any).webkitRelativePath?.split("/")[0] || "Uploaded folder";
      const usable = all
        .map((f) => ({ file: f, rel: String((f as any).webkitRelativePath || f.name).split("/").slice(1).join("/") || f.name }))
        .filter(({ file, rel }) => file.size <= 5 * 1024 * 1024 && !rel.split("/").some((s) => IGNORED_UPLOAD_DIRS.has(s)));
      const { workspace } = await agentApi<{ workspace: WorkspaceInfo }>("/api/workspaces/upload/init", { method: "POST", body: JSON.stringify({ name: rootName }) });
      let sent = 0;
      let batch: Array<{ path: string; base64: string }> = [];
      let batchBytes = 0;
      const flush = async () => {
        if (!batch.length) return;
        await agentApi(`/api/workspaces/${workspace.id}/upload`, { method: "POST", body: JSON.stringify({ files: batch }) });
        batch = [];
        batchBytes = 0;
      };
      for (const { file, rel } of usable) {
        batch.push({ path: rel, base64: await fileToBase64(file) });
        batchBytes += file.size;
        sent++;
        setUploadProgress(`Uploading ${sent} / ${usable.length} files...`);
        if (batch.length >= 100 || batchBytes > 6 * 1024 * 1024) await flush();
      }
      await flush();
      setUploadProgress(null);
      await refreshWorkspaces();
      if (select) setSelectedId(workspace.id);
      setBanner(`Uploaded ${usable.length} files into a managed copy (${all.length - usable.length} skipped: junk folders or files over 5 MB). The AI edits this copy, not your original.`);
      return workspace;
    } catch (e: any) {
      setUploadProgress(null);
      setBanner(e?.message || "Upload failed.");
      return null;
    }
  };

  const updateSettings = async (id: string, patch: { readOnly?: boolean; allowCommands?: boolean }) => {
    try {
      await agentApi(`/api/workspaces/${id}/settings`, { method: "POST", body: JSON.stringify(patch) });
      await refreshWorkspaces();
    } catch (e: any) {
      setBanner(e?.message || "Could not save the setting.");
    }
  };

  const removeWorkspace = async (ws: WorkspaceInfo) => {
    const deleteFiles =
      ws.kind === "uploaded" && window.confirm(`Also delete the uploaded copy of "${ws.name}" from disk?\n\nOK = delete the copy, Cancel = keep the files.`);
    if (!window.confirm(`Remove "${ws.name}" from the list?${ws.kind === "linked" ? "\n\nYour real folder is NOT deleted." : ""}`)) return;
    try {
      await agentApi(`/api/workspaces/${ws.id}/remove`, { method: "POST", body: JSON.stringify({ deleteFiles }) });
      await refreshWorkspaces();
      if (selectedIdRef.current === ws.id) setSelectedId(null);
    } catch (e: any) {
      setBanner(e?.message || "Could not remove the folder.");
    }
  };

  const toggleDir = (wsId: string, rel: string) => {
    const key = `${wsId}:${rel}`;
    setExpanded((x) => ({ ...x, [key]: !x[key] }));
    if (!tree[key]) void loadTree(wsId, rel);
  };

  /** Undo one applied change. Returns true when it was undone. */
  const undoChange = async (changeId: string): Promise<boolean> => {
    const wsId = selectedIdRef.current;
    if (!wsId || !changeId) return false;
    const attempt = (force: boolean) => agentApi(`/api/workspaces/${wsId}/undo`, { method: "POST", body: JSON.stringify({ changeId, force }) });
    try {
      try {
        await attempt(false);
      } catch (e: any) {
        if (/modified after/i.test(e?.message || "") && window.confirm(`${e.message}\n\nUndo anyway and discard the newer edits?`)) await attempt(true);
        else throw e;
      }
      void refreshChanges(wsId);
      void loadTree(wsId, ".");
      setNonce((n) => n + 1);
      return true;
    } catch (e: any) {
      setBanner(e?.message || "Could not undo.");
      return false;
    }
  };

  // ---- live preview ----------------------------------------------------------------------------------------------

  const openTab = (tab: PreviewTab, activate = true) => {
    setTabs((cur) => {
      let next: PreviewTab[] = cur.some((t) => t.id === tab.id)
        ? cur.map((t) => (t.id === tab.id ? ({ ...tab, view: t.view } as PreviewTab) : t))
        : [...cur, tab];
      while (next.length > 8) {
        const drop = next.findIndex((t) => t.id !== tab.id);
        next = next.filter((_, i) => i !== drop);
      }
      return next;
    });
    if (activate) setActiveTabId(tab.id);
    setPanelOpen(true);
  };

  const openFilePreview = (path: string) => {
    if (!selectedIdRef.current) return;
    openTab({ id: `file:${path}`, kind: "file", path, view: isRenderable(path) ? "preview" : "code" });
  };

  const openSnippet = (lang: string, code: string) => {
    const l = lang === "md" ? "markdown" : lang === "htm" ? "html" : lang;
    if (l !== "html" && l !== "svg" && l !== "markdown") return;
    const title = l === "markdown" ? "Markdown preview" : l === "svg" ? "SVG preview" : "HTML preview";
    openTab({ id: `snippet:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind: "snippet", title, lang: l as "html" | "svg" | "markdown", content: code, view: "preview" });
  };

  /** The AI is writing a file right now: show it growing (nothing is saved until the user approves). */
  const upsertDraft = (d: StreamingDraft) => {
    if (!livePreviewRef.current || !isRenderable(d.path)) return;
    const id = `draft:${d.path}`;
    const existed = tabsRef.current.some((t) => t.id === id);
    openTab({ id, kind: "draft", path: d.path, content: d.content, complete: d.complete, view: "preview" }, !existed);
  };

  const showDraft = (path: string) => {
    if (tabsRef.current.some((t) => t.id === `draft:${path}`)) {
      setActiveTabId(`draft:${path}`);
      setPanelOpen(true);
    }
  };

  const closeTab = (id: string) => {
    setTabs((cur) => cur.filter((t) => t.id !== id));
    setActiveTabId((cur) => (cur === id ? null : cur));
  };

  const setTabView = (id: string, view: PreviewView) => setTabs((cur) => cur.map((t) => (t.id === id ? ({ ...t, view } as PreviewTab) : t)));

  /** A change was applied: refresh lists, reload previews, and turn a finished draft into the real file. */
  const handleChangeApplied = (preview: { path?: string; tool: string }, ok: boolean) => {
    const wsId = selectedIdRef.current;
    if (wsId) {
      void refreshChanges(wsId);
      void loadTree(wsId, ".");
    }
    setNonce((n) => n + 1);
    const p = preview.path;
    if (p && ok && livePreviewRef.current) {
      setTabs((cur) => cur.filter((t) => t.id !== `draft:${p}` && !(preview.tool === "delete_file" && t.id === `file:${p}`)));
      if ((preview.tool === "write_file" || preview.tool === "edit_file") && isRenderable(p)) {
        openTab({ id: `file:${p}`, kind: "file", path: p, view: "preview" });
      }
    }
  };

  const handleChangeRejected = (preview: { path?: string }) => {
    if (preview.path) setTabs((cur) => cur.filter((t) => t.id !== `draft:${preview.path}`));
  };

  return {
    // folders
    workspaces, loaded, selected, selectedId, setSelectedId, mode, setMode, canWrite,
    autoApply, setAutoApply, livePreview, setLivePreview, autoApplyRef,
    banner, setBanner, busy, uploadProgress,
    refreshWorkspaces, linkPath, browseFolder, uploadFolder, updateSettings, removeWorkspace,
    // tree / changes
    tree, expanded, toggleDir, loadTree, changes, undoChange, branch,
    // preview
    tabs, activeTabId, setActiveTabId, panelOpen, setPanelOpen, nonce,
    openFilePreview, openSnippet, upsertDraft, showDraft, closeTab, setTabView,
    handleChangeApplied, handleChangeRejected,
  };
}

export type AgentFolders = ReturnType<typeof useAgentFolders>;
