/** "Memory": notes the person writes about their preferences. Kept on this computer and added to chat instructions. */
export const MEMORY_KEY = "sas_memory";
export const MEMORY_MAX = 2000;
export const loadMemory = (store: Pick<Storage, "getItem"> = localStorage) => (store.getItem(MEMORY_KEY) || "").slice(0, MEMORY_MAX);
export const memoryInstruction = (notes: string) =>
  notes.trim() ? `[USER PREFERENCES, written by the user]\n${notes.trim().slice(0, MEMORY_MAX)}` : "";
