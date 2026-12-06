import { readApiError } from "./api";

async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-standalone-mode": "true" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(await readApiError(res, "Request failed."));
  return (await res.json()) as T;
}

export interface InspectResult {
  exists: boolean;
  /** The part of the pasted text that is the path (the longest existing prefix). */
  matched: string;
  kind: "dir" | "file" | "none";
  name: string;
  /** The folder that would be linked (the folder itself, or a file's parent). */
  folder: string;
  file: string | null;
  blocked: string | null;
  /** Set when the path is already inside a linked folder. */
  insideId: string | null;
  insideRel: string | null;
}

export const inspectPathApi = (path: string, signal?: AbortSignal) => post<InspectResult>("/api/workspaces/inspect-path", { path, shorten: true }, signal);

export interface FetchedLink {
  ok: boolean;
  finalUrl: string;
  title: string;
  text: string;
  truncated: boolean;
}

export const fetchUrlApi = (url: string, signal?: AbortSignal) => post<FetchedLink>("/api/agent/fetch-url", { url }, signal);

export async function findFilesApi(workspaceId: string, q: string, signal?: AbortSignal): Promise<Array<{ path: string; type: "dir" | "file" | "symlink" }>> {
  const res = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/find?q=${encodeURIComponent(q)}`, { headers: { "x-standalone-mode": "true" }, signal });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}
