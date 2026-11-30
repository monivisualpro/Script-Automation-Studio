// Pure helpers for the live preview panel (kept free of React so they are unit-testable).

export type ContentKind = "markdown" | "html" | "svg" | "image" | "code";

export function contentKindOf(path: string): ContentKind {
  const ext = (path.split("?")[0].split(".").pop() || "").toLowerCase();
  if (ext === "md" || ext === "markdown" || ext === "mdx") return "markdown";
  if (ext === "html" || ext === "htm") return "html";
  if (ext === "svg") return "svg";
  if (["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico"].includes(ext)) return "image";
  return "code";
}

/** Only these get a rendered view; everything else is shown as code. */
export const isRenderable = (path: string) => contentKindOf(path) !== "code";

export function encodePath(p: string): string {
  return p.split("/").map(encodeURIComponent).join("/");
}

export function rawUrl(workspaceId: string, path: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/raw/${encodePath(path)}`;
}

/** Resolves a (relative) path found inside a document against the document's own folder. */
export function resolveRelative(basePath: string, target: string): string {
  const clean = target.split("#")[0].split("?")[0];
  if (!clean) return basePath;
  const parts = clean.startsWith("/") ? [] : basePath.split("/").slice(0, -1);
  for (const seg of clean.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

