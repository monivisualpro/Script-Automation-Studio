/**
 * History of generated scripts and storyboards. One JSON file per item in a `history` folder, so a big storyboard
 * never forces rewriting everything and a damaged file only affects one item. Works on an explicit directory (testable).
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";

export type HistoryType = "script" | "storyboard";

export interface HistoryItem {
  id: string;
  type: HistoryType;
  title: string;
  createdAt: number;
  updatedAt: number;
  data: Record<string, unknown>;
}

export interface HistorySummary {
  id: string;
  type: HistoryType;
  title: string;
  createdAt: number;
  updatedAt: number;
  preview: string;
  sizeBytes: number;
}

export const HISTORY_LIMITS = { maxItems: 200, maxItemBytes: 4 * 1024 * 1024, maxTitle: 120 } as const;

export class HistoryError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "HistoryError";
    this.status = status;
  }
}

const ID_RE = /^[a-z0-9][a-z0-9-]{7,63}$/;

export function newHistoryId(): string {
  return `${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}`;
}

function fileFor(dir: string, id: string): string {
  if (!ID_RE.test(id)) throw new HistoryError("Invalid history id.");
  return path.join(dir, `${id}.json`);
}

function clip(text: string, n: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

function previewOf(item: HistoryItem): string {
  const d = item.data as any;
  if (item.type === "script") return clip(String(d?.polishedScript || d?.rawScript || ""), 180);
  const first = Array.isArray(d?.scenes) ? d.scenes.find((s: any) => s?.text) : null;
  return clip(`${Array.isArray(d?.scenes) ? d.scenes.length : 0} scenes. ${first ? String(first.text) : String(d?.transcript || "")}`, 180);
}

function readItem(file: string): HistoryItem | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!parsed || typeof parsed.id !== "string" || (parsed.type !== "script" && parsed.type !== "storyboard")) return null;
    return parsed as HistoryItem;
  } catch {
    return null;
  }
}

export function listHistory(dir: string): HistorySummary[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const out: HistorySummary[] = [];
  for (const n of names) {
    const file = path.join(dir, n);
    const item = readItem(file);
    if (!item) continue;
    let size = 0;
    try {
      size = fs.statSync(file).size;
    } catch {
      // ignore
    }
    out.push({ id: item.id, type: item.type, title: item.title, createdAt: item.createdAt, updatedAt: item.updatedAt, preview: previewOf(item), sizeBytes: size });
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getHistory(dir: string, id: string): HistoryItem {
  const item = readItem(fileFor(dir, id));
  if (!item) throw new HistoryError("History item not found.", 404);
  return item;
}

function prune(dir: string): void {
  const all = listHistory(dir);
  for (const old of all.slice(HISTORY_LIMITS.maxItems)) {
    try {
      fs.unlinkSync(fileFor(dir, old.id));
    } catch {
      // ignore
    }
  }
}

/** Creates a new item, or updates the one with the given id. */
export function saveHistory(
  dir: string,
  input: { id?: string; type: HistoryType; title?: string; data: Record<string, unknown> }
): HistorySummary {
  if (input.type !== "script" && input.type !== "storyboard") throw new HistoryError("Unknown history type.");
  if (!input.data || typeof input.data !== "object" || Array.isArray(input.data)) throw new HistoryError("Missing data.");
  fs.mkdirSync(dir, { recursive: true });
  const now = Date.now();
  let createdAt = now;
  const id = input.id || newHistoryId();
  const file = fileFor(dir, id);
  if (input.id) {
    const existing = readItem(file);
    if (existing) createdAt = existing.createdAt;
  }
  const item: HistoryItem = {
    id,
    type: input.type,
    title: clip(input.title || "Untitled", HISTORY_LIMITS.maxTitle),
    createdAt,
    updatedAt: now,
    data: input.data,
  };
  const json = JSON.stringify(item);
  if (Buffer.byteLength(json) > HISTORY_LIMITS.maxItemBytes) throw new HistoryError("This item is too large to save (limit 4 MB).", 413);
  // write to a temp file first so a crash never leaves half a file
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, json, "utf8");
  fs.renameSync(tmp, file);
  prune(dir);
  const summary = listHistory(dir).find((s) => s.id === id);
  return summary as HistorySummary;
}

export function renameHistory(dir: string, id: string, title: string): void {
  const item = getHistory(dir, id);
  item.title = clip(title || "Untitled", HISTORY_LIMITS.maxTitle);
  item.updatedAt = Date.now();
  fs.writeFileSync(fileFor(dir, id), JSON.stringify(item), "utf8");
}

export function duplicateHistory(dir: string, id: string): HistorySummary {
  const item = getHistory(dir, id);
  return saveHistory(dir, { type: item.type, title: `${item.title} (copy)`, data: item.data });
}

export function deleteHistory(dir: string, id: string): void {
  const file = fileFor(dir, id);
  if (!fs.existsSync(file)) throw new HistoryError("History item not found.", 404);
  fs.unlinkSync(file);
}

export function clearHistory(dir: string): number {
  let n = 0;
  for (const s of listHistory(dir)) {
    try {
      fs.unlinkSync(fileFor(dir, s.id));
      n++;
    } catch {
      // ignore
    }
  }
  return n;
}
