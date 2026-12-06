/**
 * Fetches a web page for the AI (like Cline's @url): SSRF-safe, size/time limited, returned as readable text.
 *
 * Every redirect hop is validated, only http/https is allowed, and the body is capped while streaming.
 * The result is UNTRUSTED content: callers must label it so the model does not follow instructions inside it.
 */
import { validateSafeExternalUrl } from "./urlValidator.ts";

export class WebFetchError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "WebFetchError";
    this.status = status;
  }
}

export interface FetchedPage {
  url: string;
  finalUrl: string;
  title: string;
  text: string;
  truncated: boolean;
  contentType: string;
}

export interface FetchDeps {
  validate?: typeof validateSafeExternalUrl;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
  maxChars?: number;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "...", mdash: "-", ndash: "-", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', copy: "(c)" };

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeFromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeFromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function safeFromCodePoint(n: number): string {
  try {
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  } catch {
    return "";
  }
}

function absolutize(href: string, base?: string): string {
  try {
    return base ? new URL(href, base).toString() : href;
  } catch {
    return href;
  }
}

/** Light HTML -> Markdown-ish text. Not a full parser, but good enough to give a model the page's content. */
export function htmlToText(html: string, baseUrl?: string): { title: string; text: string } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "";

  let h = html.replace(/<!--[\s\S]*?-->/g, " ");
  h = h.replace(/<(script|style|noscript|svg|template|iframe|canvas|object|embed|head)\b[\s\S]*?<\/\1\s*>/gi, " ");
  // prefer the main content region when the page has one
  const main = /<(main|article)\b[^>]*>([\s\S]*?)<\/\1\s*>/i.exec(h);
  if (main && main[2].length > 400) h = main[2];
  else h = h.replace(/<(nav|footer|aside|form)\b[\s\S]*?<\/\1\s*>/gi, " ");

  h = h.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre\s*>/gi, (_m, inner) => {
    const code = decodeEntities(String(inner).replace(/<[^>]+>/g, ""));
    return `\n\n\`\`\`\n${code.replace(/\n+$/, "")}\n\`\`\`\n\n`;
  });
  h = h.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (_m, lvl, inner) => `\n\n${"#".repeat(Number(lvl))} ${String(inner).replace(/<[^>]+>/g, "").trim()}\n\n`);
  h = h.replace(/<a\b[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a\s*>/gi, (_m, d, s, inner) => {
    const href = (d ?? s ?? "").trim();
    const label = String(inner).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!label) return "";
    if (!href || href.startsWith("#") || /^(javascript|mailto|tel|data):/i.test(href)) return label;
    return `[${label}](${absolutize(href, baseUrl)})`;
  });
  h = h.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, "**$2**");
  h = h.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, "_$2_");
  h = h.replace(/<code\b[^>]*>([\s\S]*?)<\/code\s*>/gi, "`$1`");
  h = h.replace(/<li\b[^>]*>/gi, "\n- ");
  h = h.replace(/<\/(tr)\s*>/gi, "\n").replace(/<\/(td|th)\s*>/gi, " | ");
  h = h.replace(/<br\s*\/?>/gi, "\n");
  h = h.replace(/<img\b[^>]*?alt\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi, (_m, d, s) => ((d ?? s ?? "").trim() ? `[image: ${(d ?? s).trim()}]` : ""));
  h = h.replace(/<\/(p|div|section|ul|ol|table|blockquote|header|dl|dt|dd|figure|figcaption)\s*>/gi, "\n\n");
  h = h.replace(/<(p|div|section|ul|ol|table|blockquote)\b[^>]*>/gi, "\n");
  h = h.replace(/<[^>]+>/g, " ");
  h = decodeEntities(h);

  const lines = h.split("\n").map((l) => (l.trimStart().startsWith("```") ? l : l.replace(/[ \t]+/g, " ").trim()));
  const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").replace(/ \| \n/g, "\n").trim();
  return { title, text };
}

function textOnly(body: string): { title: string; text: string } {
  return { title: "", text: body.replace(/\r\n/g, "\n").trim() };
}

export async function fetchPage(rawUrl: string, deps: FetchDeps = {}): Promise<FetchedPage> {
  const validate = deps.validate ?? validateSafeExternalUrl;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 15000;
  const maxBytes = deps.maxBytes ?? 1_500_000;
  const maxChars = deps.maxChars ?? 24_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let current = String(rawUrl || "").trim();
    for (let hop = 0; hop <= 5; hop++) {
      const check = await validate(current);
      if (!check.valid || !check.sanitizedUrl) throw new WebFetchError(check.error || "That address cannot be fetched.", 400);
      const u = new URL(check.sanitizedUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new WebFetchError("Only http and https links can be fetched.", 400);

      let res: Response;
      try {
        res = await fetchImpl(check.sanitizedUrl, {
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; ScriptAutomationStudio/1.0)",
            Accept: "text/html,application/xhtml+xml,text/plain,text/markdown,application/json;q=0.9,*/*;q=0.1",
          },
        });
      } catch (e: any) {
        if (controller.signal.aborted) throw new WebFetchError(`The page did not respond within ${Math.round(timeoutMs / 1000)} seconds.`, 504);
        throw new WebFetchError(`Could not reach the page: ${e?.cause?.code || e?.message || "network error"}.`, 502);
      }

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        try {
          await res.body?.cancel();
        } catch {
          // ignore
        }
        if (!loc) throw new WebFetchError(`The page redirected (HTTP ${res.status}) without a destination.`, 502);
        current = new URL(loc, check.sanitizedUrl).toString();
        continue;
      }
      if (!res.ok) {
        try {
          await res.body?.cancel();
        } catch {
          // ignore
        }
        throw new WebFetchError(`The page returned HTTP ${res.status}.`, res.status === 404 ? 404 : 502);
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      const isHtml = /text\/html|application\/xhtml/.test(contentType) || contentType === "";
      const isText = /^text\/|application\/(json|xml|javascript)|\+(json|xml)/.test(contentType);
      if (!isHtml && !isText) {
        try {
          await res.body?.cancel();
        } catch {
          // ignore
        }
        throw new WebFetchError(`This link is ${contentType.split(";")[0] || "a binary file"}, which cannot be read as text.`, 415);
      }

      // read at most maxBytes
      const reader = res.body?.getReader();
      if (!reader) throw new WebFetchError("The page had no content.", 502);
      const chunks: Uint8Array[] = [];
      let size = 0;
      let cutOff = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        chunks.push(value);
        if (size >= maxBytes) {
          cutOff = true;
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          break;
        }
      }
      const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      const charset = /charset=([\w-]+)/.exec(contentType)?.[1] || "utf-8";
      let body: string;
      try {
        body = new TextDecoder(charset).decode(buf);
      } catch {
        body = new TextDecoder("utf-8").decode(buf);
      }

      const parsed = isHtml && /<\s*(html|body|head|div|p|h1|title)\b/i.test(body) ? htmlToText(body, check.sanitizedUrl) : textOnly(body);
      let text = parsed.text;
      let truncated = cutOff;
      if (text.length > maxChars) {
        text = text.slice(0, maxChars);
        truncated = true;
      }
      if (!text.trim()) throw new WebFetchError("The page has no readable text (it may need JavaScript to load).", 422);
      return { url: String(rawUrl), finalUrl: check.sanitizedUrl, title: parsed.title, text: truncated ? `${text}\n\n...[page truncated]` : text, truncated, contentType: contentType.split(";")[0] || "text/html" };
    }
    throw new WebFetchError("The link redirected too many times.", 508);
  } finally {
    clearTimeout(timer);
  }
}
