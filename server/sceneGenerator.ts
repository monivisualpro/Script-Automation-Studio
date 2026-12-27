/**
 * Orchestrates a storyboard: writes the scenes in small batches, checks every batch, retries what is missing,
 * repeated or failed, and reports exactly which scenes could not be written.
 * The model call is injected, so this logic is unit-tested with a fake model (see tests/sceneGenerator.test.ts).
 */
import { chunkRanges } from "./sceneBatching.ts";

export interface SceneResult {
  id: number;
  text: string;
  failed?: boolean;
}

export interface GenerateScenesOptions {
  count: number;
  batchSize: number;
  /** Writes the scenes with these (0-based) indexes. May return fewer texts than asked for. */
  writeBatch: (indexes: number[], ctx: { results: string[]; styleGuide: string }) => Promise<string[]>;
  /** Optional one-off "visual bible" (characters, setting, palette, camera look) reused by every batch. */
  makeStyleGuide?: () => Promise<string>;
  onStart?: (info: { total: number; batchSize: number; styleGuide: string }) => void;
  onScene?: (scene: SceneResult, done: number) => void;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
  /** Attempts per scene when retrying one by one (default 2). */
  retriesPerScene?: number;
}

export interface GenerateScenesResult {
  scenes: SceneResult[];
  failed: number[];
  firstError: unknown;
}

function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

/** True when two scene texts are the same (or almost the same): a model that loops writes the same scene again. */
export function isNearDuplicate(a: string, b: string): boolean {
  const x = normalizeForCompare(a);
  const y = normalizeForCompare(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const wa = new Set(x.split(" "));
  const wb = new Set(y.split(" "));
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  const union = wa.size + wb.size - inter;
  return union > 0 && inter / union >= 0.92;
}

export async function generateScenes(opts: GenerateScenesOptions): Promise<GenerateScenesResult> {
  const { count, batchSize, writeBatch, signal } = opts;
  const retries = Math.max(1, opts.retriesPerScene ?? 2);
  const results: string[] = new Array(count).fill("");
  const failed: number[] = [];
  let done = 0;
  let firstError: unknown = null;
  const aborted = () => Boolean(signal?.aborted);

  let styleGuide = "";
  if (opts.makeStyleGuide) {
    try {
      styleGuide = ((await opts.makeStyleGuide()) || "").trim();
    } catch (err) {
      // The style guide is a bonus; a failure here must never stop the storyboard (but auth errors will show up in batch 1).
      firstError = firstError || err;
    }
  }
  opts.onStart?.({ total: count, batchSize, styleGuide });

  const accept = (index: number, text: string): boolean => {
    const clean = (text || "").trim();
    if (!clean) return false;
    // A scene identical to the nearest earlier scene means the model looped: treat as missing so it is retried.
    for (let back = index - 1; back >= 0; back--) {
      if (!results[back]) continue;
      if (isNearDuplicate(clean, results[back])) return false;
      break;
    }
    results[index] = clean;
    done++;
    opts.onScene?.({ id: index + 1, text: clean }, done);
    return true;
  };

  for (const [start, end] of chunkRanges(count, batchSize)) {
    if (aborted()) break;
    const indexes = Array.from({ length: end - start }, (_, k) => start + k);
    let got: string[] = [];
    try {
      got = await writeBatch(indexes, { results, styleGuide });
    } catch (err) {
      // Auth / quota / connection problems will not fix themselves: stop on the very first batch.
      if (start === 0 && done === 0) throw err;
      firstError = firstError || err;
    }
    const missing: number[] = [];
    indexes.forEach((idx, k) => {
      if (!accept(idx, got[k] || "")) missing.push(idx);
    });
    for (const idx of missing) {
      if (aborted()) break;
      let ok = false;
      for (let attempt = 0; attempt < retries && !ok && !aborted(); attempt++) {
        try {
          const one = await writeBatch([idx], { results, styleGuide });
          ok = accept(idx, one[0] || "");
        } catch (err) {
          firstError = firstError || err;
        }
      }
      if (!ok) {
        failed.push(idx + 1);
        opts.onScene?.({ id: idx + 1, text: "", failed: true }, done);
      }
    }
    opts.onProgress?.(done, count);
  }

  const scenes: SceneResult[] = results.map((text, i) => (text ? { id: i + 1, text } : { id: i + 1, text: "", failed: true }));
  return { scenes, failed, firstError };
}
