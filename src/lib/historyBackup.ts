/** Script and storyboard History lives on disk, so it is read and written through the app's own server. */
type Fetch = typeof fetch;

async function call(fetchFn: Fetch, url: string, body?: unknown): Promise<any> {
  const res = await fetchFn(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  if (!res.ok) throw new Error(`History could not be ${body ? "read or saved" : "listed"} (${res.status}).`);
  return res.json();
}

export async function exportHistory(fetchFn: Fetch = fetch): Promise<unknown[]> {
  const { items } = await call(fetchFn, "/api/history");
  const out: unknown[] = [];
  for (const s of items) out.push((await call(fetchFn, "/api/history/get", { id: s.id })).item);
  return out;
}

/** Adds only items that are missing, and never more than fit, so nothing existing is overwritten or pruned. */
export async function importHistory(items: unknown, fetchFn: Fetch = fetch): Promise<{ added: number; skipped: number }> {
  if (!Array.isArray(items)) return { added: 0, skipped: 0 };
  const current = await call(fetchFn, "/api/history");
  const have = new Set(current.items.map((i: any) => i.id));
  const missing = items.filter((i: any) => i && typeof i.id === "string" && !have.has(i.id));
  const fit = missing.sort((a: any, b: any) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, Math.max(0, (current.max || 0) - have.size));
  // oldest first, so the newest ends up on top
  for (const { id, type, title, data } of [...fit].reverse() as any[]) await call(fetchFn, "/api/history/save", { id, type, title, data });
  return { added: fit.length, skipped: missing.length - fit.length };
}
