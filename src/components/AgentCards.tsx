import React from "react";
import { AlertTriangle, Check, Eye, FileText, Loader2, Terminal, Undo2, X } from "lucide-react";
import type { AgentItemData } from "../lib/agentSession";
import { isRenderable } from "../lib/previewPaths";

export interface AgentCardColors {
  text: string;
  muted: string;
  border: string;
  codeBg: string;
  cardBg: string;
  accent: string;
  accent2: string;
}

export function DiffView({ diff, codeBg, muted }: { diff: string; codeBg: string; muted: string }) {
  const lines = diff.split("\n");
  return (
    <pre className="mt-2 rounded-lg overflow-auto max-h-72 text-[11px] leading-snug font-mono" style={{ backgroundColor: codeBg }}>
      {lines.map((l, i) => {
        let color = muted;
        let bg = "transparent";
        if (l.startsWith("+") && !l.startsWith("+++")) {
          color = "#22c55e";
          bg = "rgba(34,197,94,0.10)";
        } else if (l.startsWith("-") && !l.startsWith("---")) {
          color = "#ef4444";
          bg = "rgba(239,68,68,0.10)";
        } else if (l.startsWith("@@")) {
          color = "#60a5fa";
        }
        return (
          <div key={i} style={{ color, backgroundColor: bg }} className="px-3 whitespace-pre">
            {l || " "}
          </div>
        );
      })}
    </pre>
  );
}

interface AgentItemViewProps {
  item: AgentItemData;
  colors: AgentCardColors;
  onDecide: (decision: "approve" | "reject") => void;
  onUndo: (changeId: string) => void;
  onOpenPreview: (path: string) => void;
  onShowDraft: (path: string) => void;
}

export const AgentItemView: React.FC<AgentItemViewProps> = ({ item, colors, onDecide, onUndo, onOpenPreview, onShowDraft }) => {
  const { text, muted, border, codeBg, cardBg, accent, accent2 } = colors;

  if (item.type === "tool") {
    return (
      <div className="max-w-[95%] px-3 py-1.5 rounded-lg text-[11px] flex items-start gap-2" style={{ border: `1px solid ${border}`, color: muted }}>
        {item.status === "running" ? (
          <Loader2 className="h-3 w-3 mt-0.5 animate-spin shrink-0" />
        ) : item.status === "ok" ? (
          <Check className="h-3 w-3 mt-0.5 shrink-0 text-green-500" />
        ) : (
          <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0 text-amber-500" />
        )}
        <span className="min-w-0 break-words">
          <b style={{ color: text }}>{item.tool}</b> {item.summary}
          {item.status === "error" && item.message ? <span className="block text-amber-500">{item.message}</span> : null}
        </span>
      </div>
    );
  }

  if (item.type === "notice") {
    return (
      <div
        role={item.tone === "error" ? "alert" : "status"}
        className="max-w-[90%] px-3 py-1.5 rounded-lg text-xs"
        style={{ border: `1px solid ${item.tone === "error" ? "rgba(239,68,68,0.5)" : border}`, color: item.tone === "error" ? "#ef4444" : muted }}
      >
        {item.text}
      </div>
    );
  }

  const pv = item.preview;
  const riskColor = pv.risk === "high" ? "#ef4444" : pv.risk === "medium" ? "#f59e0b" : "#22c55e";
  const statusLabel =
    item.status === "applied" ? "Applied" : item.status === "rejected" ? "Rejected" : item.status === "failed" ? "Failed" : item.status === "undone" ? "Undone" : "Waiting for you";

  return (
    <div
      role="group"
      aria-label={`Proposed change: ${pv.summary}`}
      className="w-full max-w-[95%] p-3 rounded-xl"
      style={{ border: `1px solid ${item.status === "pending" ? riskColor : border}`, backgroundColor: cardBg }}
    >
      <div className="flex flex-wrap items-center gap-2">
        {pv.tool === "run_command" ? <Terminal className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
        <span className="text-sm font-bold break-all">{pv.summary}</span>
        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold uppercase" style={{ color: riskColor, border: `1px solid ${riskColor}` }}>
          {pv.risk} risk
        </span>
        {typeof pv.added === "number" && (pv.added > 0 || (pv.removed ?? 0) > 0) && (
          <span className="text-[11px]">
            <span className="text-green-500">+{pv.added}</span> <span className="text-red-500">-{pv.removed ?? 0}</span>
          </span>
        )}
        <span className="ml-auto text-[11px] font-semibold" style={{ color: item.status === "applied" ? "#22c55e" : item.status === "failed" ? "#ef4444" : muted }}>
          {statusLabel}
        </span>
      </div>

      {pv.command && (
        <pre className="mt-2 p-2 rounded-lg text-xs font-mono overflow-x-auto" style={{ backgroundColor: codeBg }}>
          {pv.command}
        </pre>
      )}
      {pv.warnings.map((w) => (
        <div key={w} className="mt-1.5 text-[11px] flex items-center gap-1.5 text-amber-500">
          <AlertTriangle className="h-3 w-3" /> {w}
        </div>
      ))}

      {pv.diff && (item.status === "pending" || item.status === "failed") && <DiffView diff={pv.diff} codeBg={codeBg} muted={muted} />}
      {pv.diff && item.status !== "pending" && item.status !== "failed" && (
        <details className="mt-1.5">
          <summary className="text-[11px] cursor-pointer" style={{ color: muted }}>
            Show changes
          </summary>
          <DiffView diff={pv.diff} codeBg={codeBg} muted={muted} />
        </details>
      )}
      {item.resultText && item.status !== "pending" && pv.tool === "run_command" && (
        <pre className="mt-2 p-2 rounded-lg text-[11px] font-mono overflow-auto max-h-60" style={{ backgroundColor: codeBg }}>
          {item.resultText}
        </pre>
      )}
      {item.status === "failed" && item.resultText && pv.tool !== "run_command" && <div className="mt-1.5 text-xs text-red-500">{item.resultText}</div>}

      {item.status === "pending" && (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => onDecide("approve")} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: "#16a34a" }}>
            <Check className="h-3.5 w-3.5" /> {pv.tool === "run_command" ? "Run" : "Approve"}
          </button>
          <button type="button" onClick={() => onDecide("reject")} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer" style={{ border: `1px solid ${border}` }}>
            <X className="h-3.5 w-3.5" /> Reject
          </button>
        </div>
      )}

      {pv.path && isRenderable(pv.path) && (item.status === "applied" || item.status === "pending") && (pv.tool === "write_file" || pv.tool === "edit_file") && (
        <button
          type="button"
          onClick={() => (item.status === "pending" ? onShowDraft(pv.path!) : onOpenPreview(pv.path!))}
          className="mt-2 mr-3 inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
          style={{ color: accent2 }}
        >
          <Eye className="h-3 w-3" /> {item.status === "pending" ? "Show live draft" : "Open preview"}
        </button>
      )}
      {item.status === "applied" && item.undoable && item.changeId && (
        <button type="button" onClick={() => onUndo(item.changeId!)} className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer" style={{ color: accent }}>
          <Undo2 className="h-3 w-3" /> Undo this change
        </button>
      )}
    </div>
  );
};
