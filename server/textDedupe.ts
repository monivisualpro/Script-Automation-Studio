/**
 * Removes the "same paragraph again and again" loops that small local models produce when they run out of new
 * things to say (very common when a long word-count target is requested).
 *
 * Pure functions, no I/O, so they are unit-tested in tests/textDedupe.test.ts.
 */

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[\u200c\u200d\u200e\u200f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

function words(s: string): string[] {
  const n = norm(s);
  return n ? n.split(" ") : [];
}

function shingles(ws: string[], k = 3): Set<string> {
  const out = new Set<string>();
  if (ws.length === 0) return out;
  if (ws.length <= k) {
    out.add(ws.join(" "));
    return out;
  }
  for (let i = 0; i <= ws.length - k; i++) out.add(ws.slice(i, i + k).join(" "));
  return out;
}

/** 0..1 overlap of word triples (Jaccard). Works for any script, including Urdu / Hindi. */
export function similarity(a: string, b: string): number {
  const A = shingles(words(a));
  const B = shingles(words(b));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** "Section 2 - Title", "سیکشن 2 – ...", "सेक्शन 2 – ..." : a short line without sentence punctuation. */
export function isHeadingLine(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 90) return false;
  if (/[.!?۔؟।]\s*$/.test(t)) return false;
  return /^(section|سیکشن|सेक्शन|sezione|secci[oó]n|abschnitt|partie|bagian|bölüm|bolum)\s*\d+/iu.test(t);
}

function splitSentences(paragraph: string): string[] {
  const parts = paragraph.match(/[^.!?۔؟।]+[.!?۔؟।]*\s*/gu);
  return parts ? parts.map((p) => p.trim()).filter(Boolean) : [paragraph.trim()];
}

/** Drops repeated sentences inside one paragraph ("A. B. A. B. A.") keeping the first of each. */
export function dedupeSentences(paragraph: string, threshold = 0.9): string {
  const sentences = splitSentences(paragraph);
  if (sentences.length < 2) return paragraph;
  const kept: string[] = [];
  for (const s of sentences) {
    const n = norm(s);
    if (!n) continue;
    const isDup = kept.some((k) => {
      const kn = norm(k);
      return kn === n || (words(s).length >= 5 && similarity(k, s) >= threshold);
    });
    if (!isDup) kept.push(s);
  }
  return kept.join(" ");
}

export interface DedupeResult {
  text: string;
  removedParagraphs: number;
  removedSentences: number;
  changed: boolean;
}

/**
 * Remove repeated paragraphs / sentences / headings from a generated script.
 * - Exact or near-identical paragraphs (>= `threshold` word-triple overlap) are dropped after their first appearance.
 * - A heading whose body was removed (or that repeats an earlier heading with nothing new under it) is dropped too.
 * - Repeated sentences inside a paragraph are collapsed.
 */
export function removeRepeatedContent(input: string, threshold = 0.8): DedupeResult {
  const original = input || "";
  if (!original.trim()) return { text: original, removedParagraphs: 0, removedSentences: 0, changed: false };

  const blocks = original
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  type Item = { text: string; heading: boolean };
  const items: Item[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    // A block can be "heading line + body lines" without a blank line between them.
    if (lines.length > 1 && isHeadingLine(lines[0])) {
      items.push({ text: lines[0], heading: true });
      const body = lines.slice(1).join("\n");
      items.push({ text: body, heading: false });
    } else if (lines.length === 1 && isHeadingLine(lines[0])) {
      items.push({ text: lines[0], heading: true });
    } else {
      items.push({ text: block, heading: false });
    }
  }

  let removedParagraphs = 0;
  let removedSentences = 0;
  const keptBodies: string[] = [];
  const result: Item[] = [];

  for (const it of items) {
    if (it.heading) {
      result.push(it);
      continue;
    }
    const cleanedBody = dedupeSentences(it.text);
    if (cleanedBody !== it.text) removedSentences += Math.max(1, splitSentences(it.text).length - splitSentences(cleanedBody).length);
    const isDup = keptBodies.some((k) => norm(k) === norm(cleanedBody) || similarity(k, cleanedBody) >= threshold);
    if (isDup) {
      removedParagraphs++;
      // Its heading (the one directly above) is now empty: drop it as well.
      if (result.length && result[result.length - 1].heading) result.pop();
      continue;
    }
    keptBodies.push(cleanedBody);
    result.push({ text: cleanedBody, heading: false });
  }

  // Drop trailing / consecutive headings that ended up with no body, and a heading identical to an earlier one with no new body.
  const finalItems: Item[] = [];
  for (let i = 0; i < result.length; i++) {
    const it = result[i];
    if (it.heading) {
      const next = result[i + 1];
      if (!next || next.heading) {
        // keep a lone final "Conclusion"-style heading only if something follows; otherwise remove
        removedParagraphs++;
        continue;
      }
    }
    finalItems.push(it);
  }

  const text = finalItems.map((i) => i.text).join("\n\n").trim();
  const changed = removedParagraphs > 0 || removedSentences > 0;
  return { text: changed ? text : original.trim(), removedParagraphs, removedSentences, changed };
}

/** True when the text still looks like a loop (a long n-gram that occurs many times). Used to decide on a retry. */
export function looksLooped(text: string, minRepeats = 3): boolean {
  const ws = words(text);
  if (ws.length < 60) return false;
  const k = 8;
  const counts = new Map<string, number>();
  for (let i = 0; i <= ws.length - k; i++) {
    const g = ws.slice(i, i + k).join(" ");
    counts.set(g, (counts.get(g) || 0) + 1);
  }
  for (const c of counts.values()) if (c >= minRepeats) return true;
  return false;
}
