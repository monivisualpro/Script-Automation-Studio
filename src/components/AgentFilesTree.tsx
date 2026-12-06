import React from "react";
import { ChevronDown, ChevronRight, Eye, FileText, Folder, GitBranch, RefreshCw, Undo2 } from "lucide-react";
import type { AgentFolders } from "../hooks/useAgentFolders";

interface AgentFilesTreeProps {
  af: AgentFolders;
  colors: { text: string; muted: string; border: string; accent: string; accent2: string };
  /** Insert a file path into the message box. */
  onMention: (path: string) => void;
}

export const AgentFilesTree: React.FC<AgentFilesTreeProps> = ({ af, colors, onMention }) => {
  const { text, muted, border, accent, accent2 } = colors;
  const wsId = af.selectedId;

  if (!wsId || !af.selected) {
    return (
      <div className="p-4 text-xs leading-relaxed" style={{ color: muted }}>
        No folder selected. Choose one in the bar above the message box to browse its files here.
      </div>
    );
  }

  const renderTree = (rel: string, depth: number): React.ReactNode => {
    const entries = af.tree[`${wsId}:${rel}`];
    const pad = (d: number) => ({ paddingLeft: 8 + d * 14 });
    if (!entries) return <div className="text-xs py-1" style={{ ...pad(depth), color: muted }}>Loading...</div>;
    if (entries.length === 0) return <div className="text-xs py-1" style={{ ...pad(depth), color: muted }}>(empty)</div>;
    return entries.map((e) => {
      const key = `${wsId}:${e.path}`;
      if (e.type === "dir") {
        const open = !!af.expanded[key] && !e.ignored;
        return (
          <div key={e.path}>
            <button
              type="button"
              onClick={() => !e.ignored && af.toggleDir(wsId, e.path)}
              disabled={e.ignored}
              aria-expanded={open}
              aria-label={`Folder ${e.name}`}
              className="w-full flex items-center gap-1 py-1 pr-2 text-left text-xs hover:opacity-80 cursor-pointer disabled:cursor-default"
              style={{ ...pad(depth), color: e.ignored ? muted : text, opacity: e.ignored ? 0.5 : 1 }}
            >
              {open ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />}
              <Folder className="h-3 w-3 shrink-0" style={{ color: accent2 }} />
              <span className="truncate">{e.name}</span>
            </button>
            {open && renderTree(e.path, depth + 1)}
          </div>
        );
      }
      return (
        <div key={e.path} className="group flex items-center" style={pad(depth)}>
          <button
            type="button"
            onClick={() => af.openFilePreview(e.path)}
            aria-label={`Open ${e.path}`}
            title="Open (rendered for Markdown / HTML)"
            className="flex-1 min-w-0 flex items-center gap-1 py-1 text-left text-xs cursor-pointer hover:opacity-80"
            style={{ color: text }}
          >
            <FileText className="h-3 w-3 shrink-0" style={{ color: muted }} />
            <span className="truncate">{e.name}</span>
          </button>
          <button
            type="button"
            onClick={() => onMention(e.path)}
            aria-label={`Mention ${e.path} in your message`}
            title="Mention this file in your message"
            className="px-1.5 py-0.5 mr-1 text-[10px] rounded opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
            style={{ border: `1px solid ${border}`, color: muted }}
          >
            @
          </button>
        </div>
      );
    });
  };

  return (
    <div className="p-2 flex flex-col gap-3">
      <div>
        <div className="px-1 mb-2">
          <p className="text-[10.5px] truncate" style={{ color: muted }} title={af.selected.rootPath}>
            Working directory
          </p>
          <p className="text-xs font-semibold truncate" style={{ color: text }} title={af.selected.rootPath}>
            {af.selected.rootPath}
          </p>
          {af.branch && (
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px]" style={{ color: muted }}>
              <GitBranch className="h-3 w-3" /> {af.branch}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between px-1 mb-1">
          <h3 className="text-[11px] font-bold uppercase tracking-wide truncate" style={{ color: muted }}>
            Files
          </h3>
          <button type="button" onClick={() => void af.loadTree(wsId, ".")} aria-label="Refresh file list" className="p-1 cursor-pointer" style={{ color: muted }}>
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>
        <div className="rounded-lg py-1" style={{ border: `1px solid ${border}` }}>
          {renderTree(".", 0)}
        </div>
        <p className="px-1 mt-1.5 text-[10.5px]" style={{ color: muted }}>
          <Eye className="inline h-3 w-3 mr-1" />
          Click a file to open it. Markdown and HTML render live. Use "@" to mention a file in your message.
        </p>
      </div>

      {af.changes.length > 0 && (
        <div>
          <h3 className="px-1 text-[11px] font-bold uppercase tracking-wide mb-1" style={{ color: muted }}>
            Recent changes
          </h3>
          <ul className="flex flex-col gap-1">
            {af.changes.slice(0, 20).map((c) => (
              <li key={c.id} className="flex items-center gap-1 px-1 text-[11px]">
                <span className="flex-1 min-w-0 truncate" style={{ opacity: c.undone ? 0.5 : 1, textDecoration: c.undone ? "line-through" : "none" }} title={c.summary}>
                  {c.summary}
                </span>
                {c.undoable && !c.undone && (
                  <button type="button" onClick={() => void af.undoChange(c.id)} aria-label={`Undo: ${c.summary}`} className="p-1 cursor-pointer" style={{ color: accent }}>
                    <Undo2 className="h-3 w-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
