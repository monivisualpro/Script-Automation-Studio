/**
 * Finds folders/files and web links in what the user types or pastes, so the workspace can attach them
 * (like pasting a path into Cline or Bionic).
 *
 * Detection only proposes candidates. The server decides whether a path really exists and may be linked, so a false
 * positive costs one cheap lookup and shows nothing.
 */

export interface DetectedPath {
  /** The text to send to the server. For unquoted paths this runs to the end of the line (the server trims trailing words). */
  raw: string;
  quoted: boolean;
}

export interface DetectedUrl {
  url: string;
}

export interface DetectedReferences {
  paths: DetectedPath[];
  urls: DetectedUrl[];
}

const MAX_PER_KIND = 4;

// Well-known single-segment roots people paste on their own ("/tmp", "/Users").
const KNOWN_ROOTS = new Set(["home", "users", "mnt", "opt", "srv", "var", "tmp", "volumes", "root", "usr", "etc", "media", "workspace", "workspaces", "projects", "code", "repos", "src", "data"]);

const PRIVATE_HOST = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?$)/i;

function isPrivateUrl(url: string): boolean {
  try {
    return PRIVATE_HOST.test(new URL(url).hostname.toLowerCase());
  } catch {
    return true;
  }
}

function trimUrl(raw: string): string {
  let url = raw;
  while (url.length > 0) {
    const last = url[url.length - 1];
    if (/[.,;:!?'"*_]/.test(last)) url = url.slice(0, -1);
    else if (last === ")" && (url.match(/\)/g) || []).length > (url.match(/\(/g) || []).length) url = url.slice(0, -1);
    else if (last === "]" && (url.match(/\]/g) || []).length > (url.match(/\[/g) || []).length) url = url.slice(0, -1);
    else break;
  }
  return url;
}

function looksLikePosixPath(p: string): boolean {
  if (p.startsWith("~/")) return p.length > 2;
  if (!p.startsWith("/") || p.startsWith("//")) return false;
  const segs = p.split("/").filter(Boolean);
  if (segs.length === 0) return false;
  if (!/^[A-Za-z0-9_.~-]/.test(segs[0])) return false;
  if (segs.length >= 2) return true;
  return KNOWN_ROOTS.has(segs[0].toLowerCase());
}

export function detectReferences(text: string): DetectedReferences {
  const paths: DetectedPath[] = [];
  const urls: DetectedUrl[] = [];
  const seenPaths = new Set<string>();
  const seenUrls = new Set<string>();
  const addPath = (raw: string, quoted: boolean) => {
    let r = raw.trim();
    if (!quoted) {
      const link = /\bhttps?:\/\//i.exec(r);
      if (link && link.index > 0) r = r.slice(0, link.index).trim();
    }
    if (!r || r.length > 1000 || seenPaths.has(r) || paths.length >= MAX_PER_KIND) return;
    seenPaths.add(r);
    paths.push({ raw: r, quoted });
  };

  if (!text || text.length > 20000) return { paths, urls };

  // 1) web links (also remembered so their paths are not mistaken for folders)
  const urlRanges: Array<[number, number]> = [];
  const urlRe = /\bhttps?:\/\/[^\s<>"'`]+/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(text))) {
    urlRanges.push([m.index, m.index + m[0].length]);
    const url = trimUrl(m[0]);
    if (url.length > 8 && !seenUrls.has(url) && !isPrivateUrl(url) && urls.length < MAX_PER_KIND) {
      seenUrls.add(url);
      urls.push({ url });
    }
  }
  const inUrl = (i: number) => urlRanges.some(([a, b]) => i >= a && i < b);

  // 2) quoted paths: "C:\My Folder\app", '/home/me/my app', `~/code`
  const quotedRe = /(["'`])((?:[A-Za-z]:[\\/]|\\\\|\/|~\/)[^"'`\r\n]{1,500}?)\1/g;
  const quotedSpans: Array<[number, number]> = [];
  while ((m = quotedRe.exec(text))) {
    if (inUrl(m.index)) continue;
    const inner = m[2];
    if (/^[A-Za-z]:[\\/]/.test(inner) || inner.startsWith("\\\\") || looksLikePosixPath(inner)) {
      addPath(inner, true);
      quotedSpans.push([m.index, m.index + m[0].length]);
    }
  }
  const inQuoted = (i: number) => quotedSpans.some(([a, b]) => i >= a && i < b);

  // 3) file:// URLs
  const fileRe = /\bfile:\/\/\/?[^\s"'<>`]+/gi;
  while ((m = fileRe.exec(text))) addPath(m[0], false);

  // 4) Windows drive paths and UNC shares (rest of the line: they may contain spaces)
  const winRe = /(?<![\w:/\\.])((?:[A-Za-z]:\\|[A-Z]:\/)[^\r\n"'<>|?*`]*)/g;
  while ((m = winRe.exec(text))) {
    if (inUrl(m.index) || inQuoted(m.index)) continue;
    addPath(m[1], false);
  }
  const uncRe = /(?<![\w\\])(\\\\[A-Za-z0-9_.$-]+\\[^\r\n"'<>|?*`]*)/g;
  while ((m = uncRe.exec(text))) {
    if (inQuoted(m.index)) continue;
    addPath(m[1], false);
  }

  // 5) POSIX absolute paths and ~/ paths
  const posixRe = /(?<![\w:/\\.~-])((?:~)?\/[^\r\n"'<>|?*`]*)/g;
  while ((m = posixRe.exec(text))) {
    if (inUrl(m.index) || inQuoted(m.index)) continue;
    const raw = m[1];
    // judge by the first whitespace-delimited token; the server trims the rest
    const token = raw.split(/\s/)[0].replace(/[.,;:!?]+$/, "");
    if (looksLikePosixPath(token)) addPath(raw, false);
  }
  // "~/code" (the ~ form) is matched by the same regex because of the optional leading "~"
  return { paths, urls };
}

/** True when the text changed by a large paste (used to fetch links right away instead of waiting for a space). */
export function isLinkComplete(text: string, url: string, justPasted: boolean): boolean {
  const idx = text.indexOf(url);
  if (idx < 0) return false;
  const after = text.slice(idx + url.length);
  return justPasted || /^[\s,;)]/.test(after) || after.length > 0;
}
