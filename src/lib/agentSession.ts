/**
 * Shared types and pure helpers for running the agent inside a normal chat session.
 *
 * A chat session is a flat list of messages. Agent activity is stored in the same list so it is saved with the
 * session and survives reloads:
 *   - assistant text            -> normal message (content = visible text, rawContent = full reply incl. tool blocks)
 *   - assistant tool-only turn  -> kind "hidden" (not shown, but part of the model's history)
 *   - tool / change / notice    -> cards shown in the conversation (never sent to the model)
 *   - tool results              -> kind "toolresult" (hidden user message with the <tool_result> blocks)
 */
import type { ApiMessage, ChangePreview } from "./agentLoop.ts";

export type MessageKind = "text" | "hidden" | "toolresult" | "tool" | "change" | "notice";
export type ChangeStatus = "pending" | "applied" | "rejected" | "failed" | "undone";

export type AgentItemData =
  | { type: "tool"; tool: string; summary: string; status: "running" | "ok" | "error"; message?: string }
  | { type: "change"; preview: ChangePreview; status: ChangeStatus; resultText?: string; changeId?: string; undoable?: boolean }
  | { type: "notice"; text: string; tone: "info" | "error" };

/** A folder, file or link the user attached by pasting it. Shown under their message. */
export interface MessageRef {
  type: "folder" | "file" | "url";
  label: string;
  /** For links: where it points. */
  url?: string;
}

export interface SessionMessageLike {
  id: string;
  role: "user" | "assistant";
  content: string;
  kind?: MessageKind;
  rawContent?: string;
  /** Text the model should see in addition to `content` (e.g. the fetched text of a pasted link). Never shown. */
  context?: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  kind: "linked" | "uploaded" | "app";
  readOnly: boolean;
  allowCommands: boolean;
  rootPath: string;
  exists?: boolean;
}

export interface TreeEntry {
  name: string;
  path: string;
  type: "dir" | "file" | "symlink";
  ignored: boolean;
  size?: number;
}

/** Messages the model should see when the agent loop continues a session. */
export function toAgentHistory(messages: SessionMessageLike[]): ApiMessage[] {
  const out: ApiMessage[] = [];
  for (const m of messages) {
    const k = m.kind ?? "text";
    if (k === "tool" || k === "change" || k === "notice") continue;
    if (k === "text" && m.role === "assistant" && !m.content.trim() && !m.rawContent) continue;
    const base = m.role === "assistant" ? m.rawContent ?? m.content : m.content;
    const content = m.context ? `${base}\n\n${m.context}` : base;
    out.push({
      role: m.role,
      content,
      ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
      ...(Array.isArray(m.imageDataUrls) && m.imageDataUrls.length > 0 ? { imageDataUrls: m.imageDataUrls } : {}),
    });
  }
  return out;
}

/** Messages a plain (no folder) chat request should contain: agent cards and tool plumbing are left out. */
export function toPlainChatMessages<T extends SessionMessageLike>(messages: T[]): T[] {
  return messages.filter((m) => {
    const k = m.kind ?? "text";
    if (k !== "text") return false;
    return !(m.role === "assistant" && !m.content.trim());
  });
}

/** What the model should read for one message (visible text plus any hidden context such as fetched links). */
export function modelContent(m: { content: string; context?: string }): string {
  return m.context ? `${m.content}\n\n${m.context}` : m.content;
}

/** True when the message should be drawn as a normal chat bubble. */
export const isBubbleMessage = (m: { kind?: MessageKind }) => (m.kind ?? "text") === "text";
