/** Optional buttons above the chat box; all are off until switched on in Settings. */
export type ChatTool = "wiki" | "google" | "compare";
export const TOOLS_EVENT = "chat-tools-changed";
export const toolOn = (tool: ChatTool) => localStorage.getItem(`sas_tool_${tool}`) === "1";
export function setTool(tool: ChatTool, on: boolean) {
  localStorage.setItem(`sas_tool_${tool}`, on ? "1" : "0");
  window.dispatchEvent(new Event(TOOLS_EVENT));
}
export const googleSafeUrl = (query: string) => `https://www.google.com/search?safe=active&q=${encodeURIComponent(query.trim().slice(0, 200))}`;
