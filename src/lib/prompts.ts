/** Saved prompts, kept on this computer only. */
export interface Prompt { id: string; title: string; text: string }
const KEY = "saved-prompts";
export const PROMPTS_EVENT = "prompts-changed";

export function parsePrompts(raw: string | null): Prompt[] {
  try {
    const list = JSON.parse(raw || "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter((p) => p && typeof p.id === "string" && typeof p.title === "string" && typeof p.text === "string")
      .slice(0, 100)
      .map((p) => ({ id: p.id, title: p.title.slice(0, 80), text: p.text.slice(0, 20000) }));
  } catch {
    return [];
  }
}
export const loadPrompts = () => parsePrompts(localStorage.getItem(KEY));
export function savePrompts(list: Prompt[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(PROMPTS_EVENT));
}
/** Rough guide only (about 4 characters per token in English; Urdu uses more). */
export const roughTokens = (texts: string[]) => Math.ceil(texts.reduce((n, t) => n + t.length, 0) / 4);
