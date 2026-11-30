/**
 * Small, safe Markdown parser (CommonMark/GitHub flavoured subset) that produces an AST.
 *
 * It never produces HTML strings: the React renderer turns the AST into elements, so raw HTML typed in Markdown is shown
 * as plain text and can never execute. URLs are filtered by `safeUrl`.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "code"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "del"; c: Inline[] }
  | { t: "link"; href: string; c: Inline[] }
  | { t: "image"; src: string; alt: string }
  | { t: "softbreak" }
  | { t: "br" };

export type Align = "left" | "center" | "right" | null;

export type Block =
  | { t: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; c: Inline[]; id: string }
  | { t: "para"; c: Inline[] }
  | { t: "code"; lang: string; v: string }
  | { t: "quote"; c: Block[] }
  | { t: "list"; ordered: boolean; start: number; items: Array<{ checked: boolean | null; c: Block[] }> }
  | { t: "table"; head: Inline[][]; align: Align[]; rows: Inline[][][] }
  | { t: "hr" };

// ---------------------------------------------------------------------------------------------------------------------
// URLs
// ---------------------------------------------------------------------------------------------------------------------

/** Returns the URL if it is safe to put in a link/image, otherwise null. Relative URLs are allowed. */
export function safeUrl(raw: string, kind: "link" | "image"): string | null {
  const url = raw.trim().replace(/^<|>$/g, "");
  if (!url) return null;
  // strip control chars / whitespace the browser would ignore inside a scheme ("java\\tscript:")
  const compact = url.replace(/[\u0000-\u001f\u007f\s]/g, "").toLowerCase();
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(compact);
  if (!scheme) {
    return url.startsWith("//") ? null : url; // protocol-relative URLs could point anywhere
  }
  const s = scheme[1];
  if (kind === "link") return s === "http" || s === "https" || s === "mailto" ? url : null;
  if (s === "https" || s === "http") return url;
  if (s === "data") return /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/=]+$/i.test(compact) ? url : null;
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Inline
// ---------------------------------------------------------------------------------------------------------------------

const PUNCT = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);
const isWordChar = (c: string | undefined) => c !== undefined && /[A-Za-z0-9]/.test(c);

/** Finds the index of the `]` that closes the `[` at `open` (nesting aware, skips code spans/escapes). */
function findClosingBracket(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") {
      i++;
    } else if (c === "`") {
      const run = /^`+/.exec(s.slice(i))![0];
      const end = s.indexOf(run, i + run.length);
      if (end !== -1) i = end + run.length - 1;
      else i += run.length - 1;
    } else if (c === "[") depth++;
    else if (c === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Parses `(url "title")` starting at the `(` index. Returns the url and the index after `)`. */
function parseParen(s: string, open: number): { url: string; end: number } | null {
  let i = open + 1;
  while (i < s.length && /\s/.test(s[i])) i++;
  let url = "";
  if (s[i] === "<") {
    const close = s.indexOf(">", i);
    if (close === -1) return null;
    url = s.slice(i + 1, close);
    i = close + 1;
  } else {
    let depth = 0;
    const start = i;
    while (i < s.length) {
      const c = s[i];
      if (c === "\\" && i + 1 < s.length) {
        i += 2;
        continue;
      }
      if (/\s/.test(c)) break;
      if (c === "(") depth++;
      else if (c === ")") {
        if (depth === 0) break;
        depth--;
      }
      i++;
    }
    url = s.slice(start, i).replace(/\\([()])/g, "$1");
  }
  while (i < s.length && /\s/.test(s[i])) i++;
  if (s[i] === '"' || s[i] === "'") {
    const q = s[i];
    const close = s.indexOf(q, i + 1);
    if (close === -1) return null;
    i = close + 1;
    while (i < s.length && /\s/.test(s[i])) i++;
  }
  if (s[i] !== ")") return null;
  return { url, end: i + 1 };
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => {
    if (text) {
      out.push({ t: "text", v: text });
      text = "";
    }
  };
  let i = 0;
  const n = src.length;

  while (i < n) {
    const c = src[i];

    // backslash escape / hard break
    if (c === "\\") {
      if (src[i + 1] === "\n") {
        flush();
        out.push({ t: "br" });
        i += 2;
        continue;
      }
      if (i + 1 < n && PUNCT.test(src[i + 1])) {
        text += src[i + 1];
        i += 2;
        continue;
      }
      text += c;
      i++;
      continue;
    }

    // line breaks
    if (c === "\n") {
      const hard = /(?: {2,}|\\)$/.test(text);
      if (hard) text = text.replace(/ +$/, "");
      flush();
      out.push(hard ? { t: "br" } : { t: "softbreak" });
      i++;
      // leading spaces on the next line are insignificant
      while (src[i] === " ") i++;
      continue;
    }

    // code span
    if (c === "`") {
      const run = /^`+/.exec(src.slice(i))![0];
      const end = src.indexOf(run, i + run.length);
      if (end !== -1 && src[end + run.length] !== "`") {
        flush();
        let v = src.slice(i + run.length, end).replace(/\n/g, " ");
        if (v.length > 1 && v.startsWith(" ") && v.endsWith(" ") && v.trim()) v = v.slice(1, -1);
        out.push({ t: "code", v });
        i = end + run.length;
        continue;
      }
      text += run;
      i += run.length;
      continue;
    }

    // image / link
    if (c === "!" && src[i + 1] === "[") {
      const close = findClosingBracket(src, i + 1);
      if (close !== -1 && src[close + 1] === "(") {
        const p = parseParen(src, close + 1);
        if (p) {
          const safe = safeUrl(p.url, "image");
          flush();
          const alt = src.slice(i + 2, close);
          if (safe) out.push({ t: "image", src: safe, alt: alt.replace(/[*_`~\\]/g, "") });
          else out.push({ t: "text", v: alt });
          i = p.end;
          continue;
        }
      }
    }
    if (c === "[") {
      const close = findClosingBracket(src, i);
      if (close !== -1 && src[close + 1] === "(") {
        const p = parseParen(src, close + 1);
        if (p) {
          const inner = parseInline(src.slice(i + 1, close));
          flush();
          const safe = safeUrl(p.url, "link");
          if (safe) out.push({ t: "link", href: safe, c: inner });
          else out.push(...inner);
          i = p.end;
          continue;
        }
      }
    }

    // autolinks
    if (c === "<") {
      const m = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i.exec(src.slice(i));
      if (m) {
        flush();
        const safe = safeUrl(m[1], "link");
        out.push(safe ? { t: "link", href: safe, c: [{ t: "text", v: m[1] }] } : { t: "text", v: m[0] });
        i += m[0].length;
        continue;
      }
    }
    if ((c === "h" || c === "H") && !isWordChar(src[i - 1])) {
      const m = /^https?:\/\/[^\s<]+/i.exec(src.slice(i));
      if (m) {
        let url = m[0];
        // Drop trailing sentence punctuation, and unbalanced closers like the ")" in "(see https://a.com)".
        while (url.length > 0) {
          const last = url[url.length - 1];
          if (/[.,;:!?'"]/.test(last)) url = url.slice(0, -1);
          else if (last === ")" && (url.match(/\)/g) || []).length > (url.match(/\(/g) || []).length) url = url.slice(0, -1);
          else if (last === "]" && (url.match(/\]/g) || []).length > (url.match(/\[/g) || []).length) url = url.slice(0, -1);
          else break;
        }
        const safe = safeUrl(url, "link");
        if (safe) {
          flush();
          out.push({ t: "link", href: safe, c: [{ t: "text", v: url }] });
          i += url.length;
          continue;
        }
      }
    }

    // strikethrough
    if (c === "~" && src[i + 1] === "~") {
      const end = src.indexOf("~~", i + 2);
      if (end > i + 2 && !isSpace(src[i + 2])) {
        flush();
        out.push({ t: "del", c: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    // emphasis
    if (c === "*" || c === "_") {
      const double = src[i + 1] === c;
      const delim = double ? c + c : c;
      const after = src[i + delim.length];
      const before = src[i - 1];
      // underscores inside words (snake_case) are never emphasis; neither is "2 * 3"
      const canOpen = !isSpace(after) && (c === "*" || !isWordChar(before));
      if (canOpen) {
        let j = i + delim.length;
        let found = -1;
        while (j < n) {
          if (src[j] === "\\") {
            j += 2;
            continue;
          }
          if (src[j] === "`") {
            const run = /^`+/.exec(src.slice(j))![0];
            const e = src.indexOf(run, j + run.length);
            j = e === -1 ? j + run.length : e + run.length;
            continue;
          }
          if (src.startsWith(delim, j) && !isSpace(src[j - 1]) && (c === "*" || !isWordChar(src[j + delim.length]))) {
            // for a single delimiter do not stop at the first half of "**"
            if (!double && src[j + 1] === c && src[j - 1] !== c) {
              j += 2;
              continue;
            }
            found = j;
            break;
          }
          j++;
        }
        if (found !== -1 && found > i + delim.length) {
          flush();
          const inner = parseInline(src.slice(i + delim.length, found));
          out.push(double ? { t: "strong", c: inner } : { t: "em", c: inner });
          i = found + delim.length;
          continue;
        }
      }
      text += delim;
      i += delim.length;
      continue;
    }

    text += c;
    i++;
  }
  flush();
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------------------------------------------------

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`]*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const HR = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const LIST_ITEM = /^( *)([-*+]|\d{1,9}[.)])( +|$)(.*)$/;
const TABLE_DELIM = /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)*\|?\s*$/;

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");
}

function inlineText(nodes: Inline[]): string {
  return nodes
    .map((n) => {
      if (n.t === "text" || n.t === "code") return n.v;
      if (n.t === "image") return n.alt;
      if (n.t === "strong" || n.t === "em" || n.t === "del" || n.t === "link") return inlineText(n.c);
      return " ";
    })
    .join("");
}

function splitRow(line: string): string[] {
  let l = line.trim();
  if (l.startsWith("|")) l = l.slice(1);
  if (l.endsWith("|") && !l.endsWith("\\|")) l = l.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < l.length; i++) {
    if (l[i] === "\\" && l[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (l[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else cur += l[i];
  }
  cells.push(cur.trim());
  return cells;
}

function startsBlock(line: string): boolean {
  return FENCE.test(line) || HEADING.test(line) || HR.test(line) || /^ {0,3}>/.test(line) || /^ {0,3}([-*+]|\d{1,9}[.)])( +|$)/.test(line);
}

export function parseMarkdown(source: string): Block[] {
  let src = source.replace(/\r\n?/g, "\n").replace(/\t/g, "    ");
  const blocks: Block[] = [];

  // YAML front matter
  const fm = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(src);
  if (fm) {
    blocks.push({ t: "code", lang: "yaml", v: fm[1] });
    src = src.slice(fm[0].length);
  }
  parseBlocks(src.split("\n"), blocks);
  return blocks;
}

function parseBlocks(lines: string[], out: Block[]): void {
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    // fenced code
    const f = FENCE.exec(line);
    if (f) {
      const fence = f[1];
      const lang = f[2].trim().split(/\s+/)[0] || "";
      const indent = /^ */.exec(line)![0].length;
      const body: string[] = [];
      i++;
      while (i < lines.length) {
        const m = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]);
        if (m && m[1][0] === fence[0] && m[1].length >= fence.length) break;
        body.push(indent ? lines[i].replace(new RegExp(`^ {0,${indent}}`), "") : lines[i]);
        i++;
      }
      i++; // closing fence (or end of input for an unterminated fence, e.g. while streaming)
      out.push({ t: "code", lang, v: body.join("\n") });
      continue;
    }

    // heading
    const h = HEADING.exec(line);
    if (h) {
      const c = parseInline((h[2] || "").trim());
      out.push({ t: "heading", level: h[1].length as 1 | 2 | 3 | 4 | 5 | 6, c, id: slugify(inlineText(c)) });
      i++;
      continue;
    }

    // hr
    if (HR.test(line)) {
      out.push({ t: "hr" });
      i++;
      continue;
    }

    // blockquote
    if (/^ {0,3}>/.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) {
        inner.push(lines[i].replace(/^ {0,3}> ?/, ""));
        i++;
      }
      const c: Block[] = [];
      parseBlocks(inner, c);
      out.push({ t: "quote", c });
      continue;
    }

    // table
    if (line.includes("|") && i + 1 < lines.length && TABLE_DELIM.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = splitRow(line);
      const delim = splitRow(lines[i + 1]);
      if (head.length === delim.length || head.length > 0) {
        const align: Align[] = delim.map((d) => (d.startsWith(":") && d.endsWith(":") ? "center" : d.endsWith(":") ? "right" : d.startsWith(":") ? "left" : null));
        const rows: Inline[][][] = [];
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
          const cells = splitRow(lines[i]);
          rows.push(head.map((_, k) => parseInline(cells[k] ?? "")));
          i++;
        }
        out.push({ t: "table", head: head.map((c) => parseInline(c)), align: head.map((_, k) => align[k] ?? null), rows });
        continue;
      }
    }

    // list
    const li = LIST_ITEM.exec(line);
    if (li && /^ {0,3}([-*+]|\d{1,9}[.)])( +|$)/.test(line)) {
      const ordered = /\d/.test(li[2]);
      const marker = li[2].replace(/\d+/, "#");
      const baseIndent = li[1].length;
      const start = ordered ? parseInt(li[2], 10) : 1;
      const items: Array<{ checked: boolean | null; c: Block[] }> = [];

      while (i < lines.length) {
        const m = LIST_ITEM.exec(lines[i]);
        if (!m || m[1].length !== baseIndent || m[2].replace(/\d+/, "#") !== marker) break;
        const contentIndent = baseIndent + m[2].length + Math.max(1, Math.min(4, m[3].length || 1));
        const body: string[] = [m[4]];
        i++;
        while (i < lines.length) {
          const l = lines[i];
          if (!l.trim()) {
            // blank line: continues the item only if the next non-blank line is indented under it
            let k = i;
            while (k < lines.length && !lines[k].trim()) k++;
            if (k < lines.length && /^ */.exec(lines[k])![0].length >= contentIndent) {
              for (; i < k; i++) body.push("");
              continue;
            }
            break;
          }
          const ind = /^ */.exec(l)![0].length;
          if (ind >= contentIndent) {
            body.push(l.slice(contentIndent));
            i++;
          } else if (ind > baseIndent && !startsBlock(l.trimStart())) {
            body.push(l.trim()); // lazy continuation
            i++;
          } else if (ind > baseIndent && LIST_ITEM.test(l)) {
            body.push(l.slice(Math.min(ind, contentIndent))); // sloppy nested list indent (2 spaces)
            i++;
          } else break;
        }
        let checked: boolean | null = null;
        const task = /^\[([ xX])\]\s+/.exec(body[0]);
        if (task) {
          checked = task[1] !== " ";
          body[0] = body[0].slice(task[0].length);
        }
        const c: Block[] = [];
        parseBlocks(body, c);
        items.push({ checked, c });
        // allow one blank line between items of the same list
        let k = i;
        while (k < lines.length && !lines[k].trim()) k++;
        if (k > i && k < lines.length) {
          const nm = LIST_ITEM.exec(lines[k]);
          if (nm && nm[1].length === baseIndent && nm[2].replace(/\d+/, "#") === marker) i = k;
        }
      }
      out.push({ t: "list", ordered, start, items });
      continue;
    }

    // paragraph (with setext headings)
    const para: string[] = [line.trim()];
    i++;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) break;
      if (/^ {0,3}=+\s*$/.test(l) || /^ {0,3}-+\s*$/.test(l)) {
        const level = l.trim()[0] === "=" ? 1 : 2;
        const c = parseInline(para.join("\n"));
        out.push({ t: "heading", level: level as 1 | 2, c, id: slugify(inlineText(c)) });
        para.length = 0;
        i++;
        break;
      }
      if (startsBlock(l)) break;
      if (l.includes("|") && i + 1 < lines.length && TABLE_DELIM.test(lines[i + 1]) && lines[i + 1].includes("-")) break;
      para.push(l.trim());
      i++;
    }
    if (para.length) out.push({ t: "para", c: parseInline(para.join("\n")) });
  }
}
