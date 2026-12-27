/**
 * Long scripts (thousands of words) are written part by part instead of in one pass.
 * One pass makes models stop early (a request for 8,000 words returns ~2,000) or loop and repeat paragraphs.
 * Here the length is split into parts of about 900 words; each part gets the outline, its own slice of the source
 * material and the end of the previous part. The model call is injected, so this is unit-tested with a fake model.
 */
import { similarity, removeRepeatedContent } from "./textDedupe.ts";
import { splitIntoBeats } from "./sceneBatching.ts";

export const LONG_SCRIPT_THRESHOLD = 1800;
export const SECTION_WORDS = 900;

export type SectionRole = "intro" | "body" | "outro";

export interface SectionPlan {
  index: number;
  total: number;
  words: number;
  role: SectionRole;
}

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Splits the target length into parts of about `maxSectionWords`, the first is the intro and the last the outro. */
export function planSections(targetWords: number, maxSectionWords = SECTION_WORDS): SectionPlan[] {
  const total = Math.max(2, Math.ceil(Math.max(1, targetWords) / maxSectionWords));
  const base = Math.floor(targetWords / total);
  let remainder = targetWords - base * total;
  return Array.from({ length: total }, (_, index) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return { index, total, words: base + extra, role: index === 0 ? "intro" : index === total - 1 ? "outro" : "body" } as SectionPlan;
  });
}

export interface WriteSectionInfo extends SectionPlan {
  outline: string[];
  /** The part of the source material that belongs to this section ("" when there is none). */
  sourceSlice: string;
  /** The last ~600 characters written so far, so the next part continues instead of restarting. */
  previousTail: string;
  /** Set on the retry: why the first try was rejected. */
  retryReason?: "too-short" | "repeated";
}

export interface GenerateLongScriptOptions {
  targetWords: number;
  rawScript: string;
  writeSection: (info: WriteSectionInfo) => Promise<string>;
  /** Optional: one short title per section. A failure falls back to "Part i of n". */
  makeOutline?: (plans: SectionPlan[]) => Promise<string[]>;
  onSectionStart?: (plan: SectionPlan) => void;
  onSectionDone?: (plan: SectionPlan, text: string, wordsSoFar: number) => void;
  signal?: AbortSignal;
}

export interface LongScriptResult {
  text: string;
  sections: string[];
  words: number;
  retries: number;
}

function lastParagraph(text: string): string {
  const parts = text.trim().split(/\n\s*\n/);
  return parts[parts.length - 1] || "";
}

/** Drops a first paragraph that just repeats the end of the previous part (a common "recap" habit). */
function trimRecap(sectionText: string, previousText: string): string {
  if (!previousText) return sectionText;
  const paras = sectionText.trim().split(/\n\s*\n/);
  if (paras.length > 1 && similarity(paras[0], lastParagraph(previousText)) >= 0.8) paras.shift();
  return paras.join("\n\n");
}

export async function generateLongScript(opts: GenerateLongScriptOptions): Promise<LongScriptResult> {
  const plans = planSections(opts.targetWords);
  const aborted = () => Boolean(opts.signal?.aborted);

  let outline: string[] = [];
  if (opts.makeOutline) {
    try {
      outline = (await opts.makeOutline(plans)).map((t) => String(t || "").trim()).filter(Boolean);
    } catch {
      outline = []; // the outline is a bonus; auth/model errors will show up on the first section
    }
  }
  if (outline.length !== plans.length) outline = plans.map((p) => `Part ${p.index + 1} of ${p.total}`);

  const slices = splitIntoBeats(opts.rawScript, plans.length);
  const sections: string[] = [];
  let retries = 0;
  let joined = "";

  for (const plan of plans) {
    if (aborted()) break;
    opts.onSectionStart?.(plan);
    const base: WriteSectionInfo = { ...plan, outline, sourceSlice: slices[plan.index] || "", previousTail: joined.slice(-600) };

    const clean = (raw: string): string => trimRecap(removeRepeatedContent(raw.trim()).text, joined);
    let text = clean(await opts.writeSection(base));

    const prior = sections[sections.length - 1] || "";
    const tooShort = (t: string) => countWords(t) < plan.words * 0.6;
    const repeated = (t: string) => prior.length > 0 && t.length > 0 && similarity(t, prior) >= 0.7;

    if (!aborted() && (tooShort(text) || repeated(text))) {
      retries++;
      const reason: "too-short" | "repeated" = repeated(text) ? "repeated" : "too-short";
      try {
        const second = clean(await opts.writeSection({ ...base, retryReason: reason }));
        const better = reason === "repeated" ? !repeated(second) && second.length > 0 : countWords(second) > countWords(text);
        if (better) text = second;
      } catch {
        // keep the first try
      }
    }
    if (!text) continue; // nothing usable for this part; the final length check will show the shortfall
    sections.push(text);
    joined = sections.join("\n\n");
    opts.onSectionDone?.(plan, text, countWords(joined));
  }

  return { text: joined, sections, words: countWords(joined), retries };
}
