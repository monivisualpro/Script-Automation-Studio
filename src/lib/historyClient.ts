/** Browser side of the history feature (talks to /api/history*). Saving never throws: a failure must not disturb the user. */

export type HistoryType = "script" | "storyboard";

export interface HistorySummary {
  id: string;
  type: HistoryType;
  title: string;
  createdAt: number;
  updatedAt: number;
  preview: string;
  sizeBytes: number;
}

export interface HistoryItem {
  id: string;
  type: HistoryType;
  title: string;
  createdAt: number;
  updatedAt: number;
  data: Record<string, any>;
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // not JSON
  }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status}).`);
  return data as T;
}

export const fetchHistory = () => call<{ dir: string; items: HistorySummary[] }>("/api/history");
export const getHistoryItem = (id: string) => call<{ item: HistoryItem }>("/api/history/get", { id });
export const renameHistoryItem = (id: string, title: string) => call<{ items: HistorySummary[] }>("/api/history/rename", { id, title });
export const duplicateHistoryItem = (id: string) => call<{ items: HistorySummary[] }>("/api/history/duplicate", { id });
export const deleteHistoryItem = (id: string) => call<{ items: HistorySummary[] }>("/api/history/delete", { id });
export const clearHistoryItems = () => call<{ items: HistorySummary[] }>("/api/history/clear", {});

export async function saveHistoryEntry(entry: { id?: string; type: HistoryType; title: string; data: Record<string, unknown> }): Promise<HistorySummary | null> {
  try {
    return (await call<{ saved: HistorySummary }>("/api/history/save", entry)).saved;
  } catch {
    return null;
  }
}

function firstLine(text: string, max: number): string {
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) || "";
  return line.length > max ? line.slice(0, max - 1) + "…" : line;
}

/** A readable title for a new history entry. */
export function makeHistoryTitle(type: HistoryType, data: { polishedScript?: string; rawScript?: string; transcript?: string; scenes?: Array<{ text: string }> }): string {
  if (type === "script") {
    return firstLine(data.polishedScript || "", 70) || firstLine(data.rawScript || "", 70) || "Script";
  }
  const count = (data.scenes || []).filter((s) => s.text && s.text.trim()).length;
  const topic = firstLine(data.transcript || "", 50);
  return `${count} scenes${topic ? ` - ${topic}` : ""}`;
}

export function formatHistoryDate(ms: number, now = Date.now()): string {
  const d = new Date(ms);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return sameDay ? `Today ${time}` : `${d.toLocaleDateString()} ${time}`;
}
