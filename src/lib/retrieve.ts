/** Offline keyword search inside one long document (BM25), so a small model gets only the parts about the question. */
export const LONG_DOCUMENT = 12000;
const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]{2,}/gu) ?? [];

export function relevantParts(document: string, question: string, budget = LONG_DOCUMENT, size = 1500): string {
  const terms = [...new Set(words(question))];
  if (document.length <= budget || !terms.length) return document;
  const parts: string[] = [];
  for (let i = 0; i < document.length; i += size) parts.push(document.slice(i, i + size));
  const tokens = parts.map(words);
  const average = tokens.reduce((n, t) => n + t.length, 0) / parts.length || 1;
  const inParts = new Map(terms.map((term) => [term, tokens.filter((t) => t.includes(term)).length]));
  const scored = tokens.map((t, i) => ({
    i,
    score: terms.reduce((sum, term) => {
      const f = t.reduce((n, w) => n + (w === term ? 1 : 0), 0);
      const n = inParts.get(term)!;
      return f ? sum + Math.log(1 + (parts.length - n + 0.5) / (n + 0.5)) * ((f * 2.2) / (f + 1.2 * (0.25 + (0.75 * t.length) / average))) : sum;
    }, 0),
  }));
  const picked = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, Math.floor(budget / size));
  // nothing matched (e.g. "summarise this"): send the whole document rather than random parts
  if (!picked.length) return document;
  return picked.sort((a, b) => a.i - b.i).map((s) => `[Part ${s.i + 1} of ${parts.length}]\n${parts[s.i]}`).join("\n\n");
}
