import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Clapperboard, Copy, FileText, History, Loader2, Pencil, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getThemeConfig } from "../lib/themeConfig";
import { useEscapeToClose } from "../lib/a11y";
import {
  clearHistoryItems, deleteHistoryItem, duplicateHistoryItem, fetchHistory, formatHistoryDate, getHistoryItem, renameHistoryItem,
  type HistoryItem, type HistorySummary,
} from "../lib/historyClient";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Called with the full saved item; the app restores it into the Studio. */
  onOpenItem: (item: HistoryItem) => void;
}

/** Past scripts and storyboards: open, duplicate, rename, delete. Everything is stored on this PC (history folder). */
export const HistoryModal: React.FC<Props> = ({ isOpen, onClose, onOpenItem }) => {
  const { currentTheme } = useAuth();
  const theme = getThemeConfig(currentTheme);
  const isLight = theme.isLight;
  const [items, setItems] = useState<HistorySummary[]>([]);
  const [dir, setDir] = useState("");
  const [filter, setFilter] = useState<"all" | "script" | "storyboard">("all");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEscapeToClose(isOpen, onClose);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHistory();
      setItems(data.items);
      setDir(data.dir);
    } catch (e: any) {
      setError(e?.message || "Could not load the history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setConfirmClear(false);
      setRenaming(null);
      load();
    }
  }, [isOpen, load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => (filter === "all" || it.type === filter) && (!q || it.title.toLowerCase().includes(q) || it.preview.toLowerCase().includes(q)));
  }, [items, filter, query]);

  if (!isOpen) return null;

  const bgSurface = isLight ? "#FFFFFF" : "#181B23";
  const subtle = isLight ? "#F0F1F5" : "#11131A";
  const border = isLight ? "#E2E5EB" : "#2A2F3A";
  const text = isLight ? "#11131A" : "#E6E8EE";
  const muted = isLight ? "#52525B" : "#A1A1AA";

  const run = async (id: string, action: () => Promise<void>) => {
    setBusyId(id);
    setError(null);
    try {
      await action();
    } catch (e: any) {
      setError(e?.message || "That did not work.");
    } finally {
      setBusyId(null);
    }
  };

  const open = (it: HistorySummary) =>
    run(it.id, async () => {
      const { item } = await getHistoryItem(it.id);
      onOpenItem(item);
      onClose();
    });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="History"
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto backdrop-blur-sm ${isLight ? "bg-black/35" : "bg-black/75"}`}
    >
      <div className="w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[88vh]" style={{ backgroundColor: bgSurface, borderColor: border, color: text }}>
        <div className="px-6 py-4 border-b flex items-center justify-between gap-3" style={{ borderColor: border }}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl border" style={{ backgroundColor: subtle, borderColor: border }}>
              <History className="h-5 w-5" style={{ color: theme.secondaryAccentColor }} />
            </div>
            <div>
              <h3 className="text-base font-extrabold">History</h3>
              <p className="text-xs" style={{ color: muted }}>
                Scripts and storyboards are saved here automatically when they finish.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" title="Close" className="p-2 rounded-xl border cursor-pointer" style={{ backgroundColor: subtle, borderColor: border, color: text }}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b flex flex-wrap items-center gap-2" style={{ backgroundColor: subtle, borderColor: border }}>
          {(["all", "script", "storyboard"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
              style={{ backgroundColor: filter === f ? theme.secondaryAccentColor : "transparent", color: filter === f ? "#FFFFFF" : muted }}
            >
              {f === "all" ? "All" : f === "script" ? "Scripts" : "Storyboards"}
            </button>
          ))}
          <div className="flex-1 min-w-[140px] relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: muted }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Search history"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: border, color: text }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {error && (
            <p className="text-xs font-bold text-red-400" role="alert">
              {error}
            </p>
          )}
          {loading && (
            <div className="flex items-center justify-center py-8" style={{ color: muted }}>
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}
          {!loading && shown.length === 0 && (
            <div className="text-center text-xs py-10 rounded-2xl border" style={{ borderColor: border, color: muted }}>
              {items.length === 0 ? "Nothing saved yet. Generate a script or a storyboard and it appears here." : "No matches."}
            </div>
          )}
          {shown.map((it) => (
            <div key={it.id} className="rounded-2xl border p-3" style={{ borderColor: border, backgroundColor: subtle, opacity: busyId === it.id ? 0.6 : 1 }}>
              <div className="flex items-start gap-3">
                <div className="mt-0.5" style={{ color: theme.accentColor }}>
                  {it.type === "script" ? <FileText className="h-4 w-4" /> : <Clapperboard className="h-4 w-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  {renaming?.id === it.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const value = renaming.value;
                        setRenaming(null);
                        run(it.id, async () => setItems((await renameHistoryItem(it.id, value)).items));
                      }}
                      className="flex gap-2"
                    >
                      <input
                        autoFocus
                        value={renaming.value}
                        onChange={(e) => setRenaming({ id: it.id, value: e.target.value })}
                        aria-label="New title"
                        className="flex-1 px-2 py-1 rounded-lg border text-xs bg-transparent focus:outline-none"
                        style={{ borderColor: border, color: text }}
                      />
                      <button type="submit" className="px-2.5 py-1 rounded-lg text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: theme.secondaryAccentColor }}>
                        Save
                      </button>
                    </form>
                  ) : (
                    <button type="button" onClick={() => open(it)} className="text-left w-full cursor-pointer" title="Open in the Studio">
                      <div className="text-sm font-extrabold truncate">{it.title}</div>
                      <div className="text-[11px] font-mono mt-0.5" style={{ color: muted }}>
                        {it.type === "script" ? "Script" : "Storyboard"} - {formatHistoryDate(it.updatedAt)}
                      </div>
                      <p className="text-xs mt-1 line-clamp-2" style={{ color: muted }}>
                        {it.preview}
                      </p>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => open(it)} className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: theme.accentColor }}>
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => run(it.id, async () => setItems((await duplicateHistoryItem(it.id)).items))}
                    aria-label={`Duplicate ${it.title}`}
                    title="Duplicate"
                    className="p-1.5 rounded-lg border cursor-pointer"
                    style={{ borderColor: border, color: muted }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenaming({ id: it.id, value: it.title })}
                    aria-label={`Rename ${it.title}`}
                    title="Rename"
                    className="p-1.5 rounded-lg border cursor-pointer"
                    style={{ borderColor: border, color: muted }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => run(it.id, async () => setItems((await deleteHistoryItem(it.id)).items))}
                    aria-label={`Delete ${it.title}`}
                    title="Delete"
                    className="p-1.5 rounded-lg border cursor-pointer hover:text-red-400"
                    style={{ borderColor: border, color: muted }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="px-6 py-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono" style={{ borderColor: border, color: muted }}>
          <span className="truncate" title={dir}>
            {items.length} saved{dir ? ` in ${dir}` : ""}
          </span>
          {items.length > 0 &&
            (confirmClear ? (
              <span className="flex items-center gap-2">
                <span>Delete all {items.length} items?</span>
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmClear(false);
                    try {
                      setItems((await clearHistoryItems()).items);
                    } catch (e: any) {
                      setError(e?.message || "Could not clear the history.");
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg font-bold text-white cursor-pointer"
                  style={{ backgroundColor: "#DC2626" }}
                >
                  Yes, delete all
                </button>
                <button type="button" onClick={() => setConfirmClear(false)} className="px-2.5 py-1 rounded-lg border font-bold cursor-pointer" style={{ borderColor: border }}>
                  Cancel
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmClear(true)} className="px-2.5 py-1 rounded-lg border font-bold cursor-pointer" style={{ borderColor: border }}>
                Clear all
              </button>
            ))}
        </div>
      </div>
    </div>
  );
};
