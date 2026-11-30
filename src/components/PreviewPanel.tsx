import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, FileText, Folder, Loader2, Monitor, RefreshCw, Smartphone, Tablet, X } from "lucide-react";
import { MarkdownView, type MarkdownColors } from "./MarkdownView";
import { readApiError } from "../lib/api";
import { contentKindOf, isRenderable, rawUrl, resolveRelative, type ContentKind } from "../lib/previewPaths";

export { isRenderable, contentKindOf };

export type PreviewView = "preview" | "code";

export type PreviewTab =
  | { id: string; kind: "file"; path: string; view: PreviewView }
  | { id: string; kind: "draft"; path: string; content: string; complete: boolean; view: PreviewView }
  | { id: string; kind: "snippet"; title: string; lang: "html" | "svg" | "markdown"; content: string; view: PreviewView };

function wrapHtml(html: string): string {
  if (/<!doctype|<html[\s>]/i.test(html)) return html;
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;font-family:system-ui,sans-serif">${html}`;
}

const SANDBOX = "allow-scripts allow-forms allow-modals allow-popups";

// ---------------------------------------------------------------------------------------------------------------------

function useFileText(workspaceId: string | null, path: string | null, nonce: number) {
  const [state, setState] = useState<{ text: string; loading: boolean; error: string | null; truncated: boolean }>({ text: "", loading: !!path, error: null, truncated: false });
  useEffect(() => {
    if (!workspaceId || !path) return;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/file?path=${encodeURIComponent(path)}`, { headers: { "x-standalone-mode": "true" } })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readApiError(res, "Could not open the file."));
        return res.json();
      })
      .then((d) => !cancelled && setState({ text: String(d.content ?? ""), loading: false, error: null, truncated: Boolean(d.truncated) }))
      .catch((e) => !cancelled && setState({ text: "", loading: false, error: e?.message || "Could not open the file.", truncated: false }));
    return () => {
      cancelled = true;
    };
  }, [workspaceId, path, nonce]);
  return state;
}

/** Posts unsaved HTML to the server (debounced) and frames it with the same sandbox as real files. */
function SnippetFrame({ html, title, width, colors }: { html: string; title: string; width: string; colors: MarkdownColors }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tokenRef = useRef<string | undefined>(undefined);
  const versionRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/preview/snippet", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-standalone-mode": "true" },
          body: JSON.stringify({ html: wrapHtml(html), token: tokenRef.current }),
        });
        if (!res.ok) throw new Error(await readApiError(res, "Could not start the preview."));
        const d = await res.json();
        if (cancelled) return;
        tokenRef.current = d.token;
        versionRef.current += 1;
        setError(null);
        setUrl(`${d.url}?v=${versionRef.current}`);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Could not start the preview.");
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [html]);

  if (error) return <div className="p-4 text-xs text-red-500" role="alert">{error}</div>;
  if (!url) return <div className="p-4 text-xs flex items-center gap-2" style={{ color: colors.muted }}><Loader2 className="h-3.5 w-3.5 animate-spin" /> Starting preview...</div>;
  return <iframe title={title} src={url} sandbox={SANDBOX} referrerPolicy="no-referrer" className="h-full bg-white" style={{ width, maxWidth: "100%", border: 0 }} />;
}

function CodeView({ text, colors }: { text: string; colors: MarkdownColors }) {
  const lines = text.split("\n");
  return (
    <pre className="m-0 p-3 text-xs leading-relaxed font-mono overflow-auto h-full" style={{ backgroundColor: colors.codeBg, color: colors.text }}>
      {lines.map((l, i) => (
        <div key={i} className="flex">
          <span className="select-none text-right pr-3 shrink-0" style={{ color: colors.muted, minWidth: "3ch", opacity: 0.6 }}>{i + 1}</span>
          <span className="whitespace-pre">{l || " "}</span>
        </div>
      ))}
    </pre>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

type Device = "full" | "tablet" | "phone";
const DEVICE_WIDTH: Record<Device, string> = { full: "100%", tablet: "768px", phone: "390px" };

interface PreviewBodyProps {
  workspaceId: string | null;
  tab: PreviewTab;
  nonce: number;
  colors: MarkdownColors;
  onSetView: (id: string, view: PreviewView) => void;
  onOpenPath: (path: string) => void;
}

const PreviewBody: React.FC<PreviewBodyProps> = ({ workspaceId, tab, nonce, colors, onSetView, onOpenPath }) => {
  const [device, setDevice] = useState<Device>("full");
  const [manualReload, setManualReload] = useState(0);

  const filePath = tab && tab.kind === "file" ? tab.path : null;
  const needsText = !!tab && (tab.kind === "file") && (tab.view === "code" || contentKindOf(tab.path) === "markdown" || contentKindOf(tab.path) === "code");
  const fileText = useFileText(workspaceId, needsText ? filePath : null, nonce + manualReload);

  const path = tab.kind === "snippet" ? "" : tab.path;
  const kind: ContentKind = tab.kind === "snippet" ? (tab.lang === "markdown" ? "markdown" : tab.lang) : contentKindOf(path);
  const canRender = kind !== "code";
  const view: PreviewView = canRender ? tab.view : "code";
  const label = tab.kind === "snippet" ? tab.title : tab.path;
  const isFrame = view === "preview" && (kind === "html" || kind === "svg");
  const href = tab.kind === "file" && workspaceId ? `${rawUrl(workspaceId, tab.path)}?v=${nonce + manualReload}` : null;

  const toolbarBtn = "p-1.5 rounded-lg cursor-pointer hover:opacity-80";

  const body = (() => {
    if (tab.kind === "file") {
      if (view === "preview" && (kind === "html" || kind === "svg")) {
        return workspaceId ? (
          <iframe key={`${tab.id}-${nonce}-${manualReload}`} title={`Preview of ${tab.path}`} src={href!} sandbox={SANDBOX} referrerPolicy="no-referrer" className="h-full bg-white" style={{ width: DEVICE_WIDTH[device], maxWidth: "100%", border: 0 }} />
        ) : null;
      }
      if (view === "preview" && kind === "image") {
        return workspaceId ? (
          <div className="h-full overflow-auto flex items-start justify-center p-4" style={{ backgroundColor: colors.codeBg }}>
            <img src={href!} alt={tab.path} className="max-w-full h-auto" />
          </div>
        ) : null;
      }
      if (fileText.loading && !fileText.text) return <div className="p-4 text-xs flex items-center gap-2" style={{ color: colors.muted }}><Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...</div>;
      if (fileText.error) return <div className="p-4 text-xs text-red-500" role="alert">{fileText.error}</div>;
      if (view === "preview" && kind === "markdown") {
        return (
          <div className="h-full overflow-auto px-5 py-3">
            <MarkdownView
              source={fileText.text}
              colors={colors}
              resolveSrc={(src) => (/^(https?:|data:)/i.test(src) || !workspaceId ? src : `${rawUrl(workspaceId, resolveRelative(tab.path, src))}?v=${nonce}`)}
              onRelativeLink={(h) => onOpenPath(resolveRelative(tab.path, h))}
            />
            {fileText.truncated && <p className="text-[11px]" style={{ color: colors.muted }}>Preview truncated: the file is very long.</p>}
          </div>
        );
      }
      return <CodeView text={fileText.text} colors={colors} />;
    }

    const content = tab.content;
    if (tab.kind === "draft" || tab.kind === "snippet") {
      const k: ContentKind = tab.kind === "snippet" ? (tab.lang === "markdown" ? "markdown" : tab.lang) : contentKindOf(tab.path);
      if (view === "preview" && (k === "html" || k === "svg")) return <SnippetFrame html={content} title={label} width={DEVICE_WIDTH[device]} colors={colors} />;
      if (view === "preview" && k === "markdown") {
        return (
          <div className="h-full overflow-auto px-5 py-3">
            <MarkdownView
              source={content}
              colors={colors}
              resolveSrc={(src) => (tab.kind === "draft" && workspaceId && !/^(https?:|data:)/i.test(src) ? rawUrl(workspaceId, resolveRelative(tab.path, src)) : src)}
              onRelativeLink={(h) => tab.kind === "draft" && onOpenPath(resolveRelative(tab.path, h))}
            />
          </div>
        );
      }
      return <CodeView text={content} colors={colors} />;
    }
    return null;
  })();

  return (
    <>
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5" style={{ borderBottom: `1px solid ${colors.border}` }}>
        {canRender && (
          <div role="group" aria-label="View" className="flex p-0.5 rounded-lg" style={{ border: `1px solid ${colors.border}` }}>
            {(["preview", "code"] as const).map((v) => (
              <button key={v} type="button" onClick={() => onSetView(tab.id, v)} aria-pressed={view === v} className="px-2.5 py-0.5 rounded-md text-[11px] font-bold cursor-pointer capitalize" style={view === v ? { backgroundColor: colors.accent, color: "#fff" } : { color: colors.muted }}>
                {v}
              </button>
            ))}
          </div>
        )}
        <span className="text-[11px] truncate flex-1 min-w-0" style={{ color: colors.muted }} title={label}>{label}</span>
        {isFrame && (
          <div role="group" aria-label="Device size" className="flex">
            {([["full", Monitor, "Full width"], ["tablet", Tablet, "Tablet (768px)"], ["phone", Smartphone, "Phone (390px)"]] as const).map(([d, Icon, name]) => (
              <button key={d} type="button" onClick={() => setDevice(d)} aria-pressed={device === d} aria-label={name} title={name} className={toolbarBtn} style={{ color: device === d ? colors.accent : colors.muted }}>
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}
        {tab.kind === "file" && (
          <button type="button" onClick={() => setManualReload((n) => n + 1)} aria-label="Reload preview" title="Reload" className={toolbarBtn} style={{ color: colors.muted }}>
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        )}
        {href && (kind === "html" || kind === "svg" || kind === "image") && (
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Open in a new browser tab" title="Open in a new browser tab" className={toolbarBtn} style={{ color: colors.muted }}>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      <div className="flex-1 min-h-0 flex justify-center" style={{ backgroundColor: isFrame ? colors.codeBg : undefined }}>
        <div className="w-full h-full min-h-0 flex justify-center">{body}</div>
      </div>
    </>
  );
};


// ---------------------------------------------------------------------------------------------------------------------

export const FILES_TAB_ID = "__files__";

interface PreviewPanelProps {
  workspaceId: string | null;
  tabs: PreviewTab[];
  activeId: string | null;
  /** Bumped whenever the AI changes files so open previews reload. */
  nonce: number;
  colors: MarkdownColors;
  cardBg: string;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onClosePanel: () => void;
  onSetView: (id: string, view: PreviewView) => void;
  onOpenPath: (path: string) => void;
  /** When given, a permanent "Files" tab shows this content (the folder tree). */
  filesContent?: React.ReactNode;
  /** Fit inside the chat workspace (full-height column on large screens, overlay on small ones). */
  embedded?: boolean;
}

export const PreviewPanel: React.FC<PreviewPanelProps> = ({ workspaceId, tabs, activeId, nonce, colors, cardBg, onSelect, onClose, onClosePanel, onSetView, onOpenPath, filesContent, embedded }) => {
  const hasFiles = filesContent !== undefined;
  const showFiles = hasFiles && (activeId === FILES_TAB_ID || tabs.length === 0);
  const tab = showFiles ? null : tabs.find((t) => t.id === activeId) || tabs[0] || null;
  if (!showFiles && !tab) return null;

  const frame = embedded
    ? "fixed inset-0 z-40 lg:static lg:z-auto lg:w-[44%] lg:max-w-[680px] lg:border-l shrink-0 flex flex-col overflow-hidden"
    : "lg:w-[44%] shrink-0 rounded-2xl flex flex-col min-h-[55vh] lg:h-[calc(100vh-120px)] overflow-hidden";
  const tabBtnBase = "flex items-center gap-1.5 text-xs cursor-pointer";

  return (
    <aside className={frame} style={{ backgroundColor: cardBg, border: embedded ? undefined : `1px solid ${colors.border}`, borderLeft: embedded ? `1px solid ${colors.border}` : undefined }} aria-label="Files and live preview">
      <div className="flex items-center gap-1 px-2 pt-2 overflow-x-auto" role="tablist" aria-label="Open previews" style={{ borderBottom: `1px solid ${colors.border}` }}>
        {hasFiles && (
          <div className="flex items-center rounded-t-lg shrink-0" style={{ backgroundColor: showFiles ? colors.codeBg : "transparent", border: showFiles ? `1px solid ${colors.border}` : "1px solid transparent", borderBottom: "none" }}>
            <button type="button" role="tab" aria-selected={showFiles} onClick={() => onSelect(FILES_TAB_ID)} className={`${tabBtnBase} px-3 py-1.5`} style={{ color: showFiles ? colors.text : colors.muted }}>
              <Folder className="h-3 w-3 shrink-0" /> Files
            </button>
          </div>
        )}
        {tabs.map((t) => {
          const active = !showFiles && !!tab && t.id === tab.id;
          const name = t.kind === "snippet" ? t.title : t.path.split("/").pop() || t.path;
          return (
            <div key={t.id} className="flex items-center rounded-t-lg shrink-0" style={{ backgroundColor: active ? colors.codeBg : "transparent", border: active ? `1px solid ${colors.border}` : "1px solid transparent", borderBottom: "none" }}>
              <button type="button" role="tab" aria-selected={active} onClick={() => onSelect(t.id)} title={t.kind === "snippet" ? t.title : t.path} className={`${tabBtnBase} pl-2.5 pr-1 py-1.5 max-w-[160px]`} style={{ color: active ? colors.text : colors.muted }}>
                <FileText className="h-3 w-3 shrink-0" />
                <span className="truncate">{name}</span>
                {t.kind === "draft" && !t.complete && <Loader2 className="h-3 w-3 animate-spin shrink-0" aria-label="being written" />}
                {t.kind === "draft" && t.complete && <span className="text-[9px] uppercase font-bold" style={{ color: colors.accent }}>draft</span>}
              </button>
              <button type="button" onClick={() => onClose(t.id)} aria-label={`Close ${name}`} className="p-1 mr-1 cursor-pointer hover:opacity-70" style={{ color: colors.muted }}>
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
        <button type="button" onClick={onClosePanel} aria-label="Close side panel" className="ml-auto p-1.5 cursor-pointer hover:opacity-70 shrink-0" style={{ color: colors.muted }}>
          <X className="h-4 w-4" />
        </button>
      </div>
      {showFiles ? (
        <div className="flex-1 min-h-0 overflow-y-auto">{filesContent}</div>
      ) : tab ? (
        <PreviewBody key={tab.id} workspaceId={workspaceId} tab={tab} nonce={nonce} colors={colors} onSetView={onSetView} onOpenPath={onOpenPath} />
      ) : null}
    </aside>
  );
};
