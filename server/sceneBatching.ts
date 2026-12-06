/**
 * Helpers for building a storyboard scene by scene.
 *
 * Why: asking one model call for 60-100 scenes x 15 lines each overruns the output budget (especially on local
 * models), so the JSON is cut off, scenes are missing or repeated and the requested count is never reached.
 * Instead the transcript is split into exactly N ordered "beats" here (pure code, always exact), and the model only
 * has to describe a few beats per call. The route verifies every batch and retries what is missing.
 */

export const MAX_SCENES = 500;

export function clampSceneCount(raw: unknown, fallback = 10): number {
  const n = typeof raw === "number" ? raw : parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(MAX_SCENES, Math.floor(n));
}

function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\r/g, "").trim();
  if (!cleaned) return [];
  // Sentence ends for English, Urdu (۔ ؟) and Hindi (।), or a line break.
  const parts = cleaned.split(/(?<=[.!?؟۔।…])\s+|\n+/u).map((p) => p.trim()).filter(Boolean);
  return parts;
}

function wordCount(s: string): number {
  const t = s.trim();
  return t ? t.split(/\s+/).length : 0;
}

/**
 * Splits `transcript` into exactly `count` ordered, non-empty pieces of roughly equal word count.
 * Never cuts inside a word. If the transcript has fewer words than `count`, pieces are repeated-free but the last
 * ones may be empty strings only when there are not enough words at all (callers treat "" as "continue the story").
 */
export function splitIntoBeats(transcript: string, count: number): string[] {
  const n = clampSceneCount(count, 1);
  const sentences = splitSentences(transcript);
  const totalWords = sentences.reduce((a, s) => a + wordCount(s), 0);
  if (totalWords === 0) return Array.from({ length: n }, () => "");

  // Break very long sentences into word slices so we always have enough units to reach `n` beats.
  const units: string[] = [];
  const maxUnitWords = Math.max(6, Math.ceil(totalWords / n));
  for (const s of sentences) {
    const words = s.split(/\s+/);
    if (words.length <= maxUnitWords * 1.5) {
      units.push(s);
    } else {
      for (let i = 0; i < words.length; i += maxUnitWords) units.push(words.slice(i, i + maxUnitWords).join(" "));
    }
  }

  const beats: string[] = [];
  const target = totalWords / n;
  let acc: string[] = [];
  let accWords = 0;
  let consumed = 0;
  for (let u = 0; u < units.length; u++) {
    const w = wordCount(units[u]);
    acc.push(units[u]);
    accWords += w;
    consumed += w;
    const beatsLeft = n - beats.length - 1; // beats still to fill after this one
    const unitsLeft = units.length - u - 1;
    const reachedTarget = consumed >= target * (beats.length + 1) - w / 2;
    // Close the beat when we reached the target, but never leave later beats without any unit.
    if (beats.length < n - 1 && (reachedTarget || unitsLeft <= beatsLeft)) {
      beats.push(acc.join(" "));
      acc = [];
      accWords = 0;
    }
  }
  if (acc.length > 0 || beats.length < n) beats.push(acc.join(" "));
  while (beats.length < n) beats.push("");
  return beats.slice(0, n);
}

/** Batch size: fewer scenes per call when each scene is long or the model is small/local. */
export function pickBatchSize(linesPerScene: number, isLocal: boolean): number {
  const budget = isLocal ? 60 : 140; // rough "lines per call" the model can write reliably
  const size = Math.floor(budget / Math.max(3, linesPerScene));
  return Math.max(isLocal ? 1 : 2, Math.min(isLocal ? 4 : 8, size));
}

export function chunkRanges(total: number, size: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let start = 0; start < total; start += size) out.push([start, Math.min(total, start + size)]);
  return out;
}

/** Removes "Scene 3:", "Line 2 -" and markdown noise a model sometimes adds, keeps real line breaks. */
export function normalizeSceneText(text: unknown): string {
  if (typeof text !== "string") return "";
  return text
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]\s+)?(?:scene\s*\d+\s*[:.\-–]\s*|line\s*\d+\s*[:.\-–]\s*)/i, "").trim())
    .filter((l) => l.length > 0)
    .join("\n")
    .trim();
}

/** Takes the model's parsed JSON and returns up to `expected` scene texts, in order, ignoring the ids it invented. */
export function pickBatchScenes(parsed: any, expected: number): string[] {
  const arr = Array.isArray(parsed?.scenes) ? parsed.scenes : Array.isArray(parsed) ? parsed : [];
  const texts = arr
    .map((s: any) => normalizeSceneText(typeof s === "string" ? s : s?.text))
    .filter((t: string) => t.length > 0);
  return texts.slice(0, expected);
}
