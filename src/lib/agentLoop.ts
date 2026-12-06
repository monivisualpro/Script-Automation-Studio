/**
 * Framework-free agent loop for the Agent Workbench.
 *
 * Flow per step:  model reply (streamed) -> parse tool calls (server) -> run reads / ask approval for changes ->
 * send the tool results back to the model -> repeat until the model stops calling tools (or limits are hit).
 *
 * The UI only supplies callbacks, so this logic can be unit-tested with a fake fetch.
 */
import { readApiError } from "./api.ts";

export type AgentMode = "chat" | "agent";

export interface ApiMessage {
  role: "user" | "assistant";
  content: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
}

export interface AgentCall {
  id: string;
  tool: string;
  kind: "read" | "write" | "run";
  args: Record<string, any>;
  summary: string;
}

export interface ChangePreview {
  actionId: string;
  tool: string;
  summary: string;
  path?: string;
  command?: string;
  diff?: string;
  added?: number;
  removed?: number;
  risk: "low" | "medium" | "high";
  warnings: string[];
}

export type ApprovalDecision = "approve" | "reject";

export interface AgentEvents {
  onAssistantStart(): void;
  /** Called while streaming with the visible text so far (tool blocks removed). */
  onAssistantDelta(visibleText: string, preparingAction: boolean): void;
  /** Optional: the file being written right now (partial content), for live preview before approval. */
  onDraft?(draft: StreamingDraft): void;
  /** `raw` is the full reply including tool blocks: it must be kept as conversation history. */
  onAssistantDone(info: { text: string; raw: string; calls: AgentCall[]; modelUsed?: string; providerUsed?: string; truncated: boolean }): void;
  onToolStart(call: AgentCall): void;
  onToolResult(call: AgentCall, result: { ok: boolean; message: string }): void;
  onApprovalNeeded(call: AgentCall, preview: ChangePreview): Promise<ApprovalDecision>;
  onChangeApplied(call: AgentCall, preview: ChangePreview, result: { ok: boolean; summary: string; changeId?: string; undoable?: boolean; output?: string; exitCode?: number | null }): void;
  onRejected(call: AgentCall, preview: ChangePreview): void;
  onNotice(message: string): void;
  /** Optional: the tool results about to be sent back to the model (so the caller can persist them as history). */
  onToolResults?(content: string): void;
}

export interface RunAgentOptions {
  /** The new user message. Pass null when `history` already ends with it (continuing a saved conversation). */
  userText: string | null;
  /** Provider conversation; the loop appends to it (user text, assistant raw replies, tool results). */
  history: ApiMessage[];
  mode: AgentMode;
  workspaceId: string | null;
  headers: Record<string, string>;
  model?: string;
  systemInstruction?: string;
  /** Extra fields merged into the /api/agent/step body (e.g. providerConfig, temperature). */
  extraBody?: Record<string, any>;
  autoApprove: () => boolean;
  signal: AbortSignal;
  /** Safety limit on model turns for one task (default 40). */
  maxSteps?: number;
  /** How many times the loop may push the model to keep going on its own when it stalls (default 4, 0 = never). */
  maxNudges?: number;
  events: AgentEvents;
  fetchImpl?: typeof fetch;
}

export interface RunAgentResult {
  steps: number;
  finished: boolean;
  stoppedBy: "done" | "abort" | "step-limit" | "error";
  error?: string;
}

export interface StreamingDraft {
  path: string;
  content: string;
  /** True once the closing </write_file> has arrived. */
  complete: boolean;
}

/** The file the model is currently writing (from a partial reply), so the UI can preview it while it streams. */
export function extractStreamingWrite(raw: string): StreamingDraft | null {
  const re = /<write_file\b([^>]*)>/gi;
  let last: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) last = m;
  if (!last) return null;
  const pm = /path\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(last[1]);
  const path = pm ? pm[1] ?? pm[2] : "";
  if (!path) return null;
  let body = raw.slice(last.index + last[0].length);
  const close = body.search(/<\/write_file\s*>/i);
  const complete = close !== -1;
  if (complete) body = body.slice(0, close);
  body = body.replace(/^\r?\n/, "");
  const fence = /^```[\w.+-]*\r?\n/.exec(body);
  if (fence) body = body.slice(fence[0].length);
  if (complete) body = body.replace(/\r?\n```\s*$/, "").replace(/\r?\n$/, "");
  return { path, content: body, complete };
}

const TAG_START = /<(tool_call|write_file|edit_file|delete_file|move_file|make_dir|run_command)\b/i;

/** While streaming, hide tool blocks (they can be huge) and report that an action is being prepared. */
export function visibleStreamText(raw: string): { visible: string; preparingAction: boolean } {
  const m = TAG_START.exec(raw);
  if (!m) return { visible: raw.trim(), preparingAction: false };
  return { visible: raw.slice(0, m.index).replace(/```[\w-]*\s*$/, "").trim(), preparingAction: true };
}

async function postJson(fetchImpl: typeof fetch, url: string, body: unknown, headers: Record<string, string>, signal?: AbortSignal) {
  return fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-standalone-mode": "true", ...headers },
    body: JSON.stringify(body),
    signal,
  });
}

interface StepResult {
  raw: string;
  text: string;
  calls: AgentCall[];
  parseErrors: string[];
  modelUsed?: string;
  providerUsed?: string;
  truncated: boolean;
}

async function streamStep(opts: RunAgentOptions, fetchImpl: typeof fetch): Promise<StepResult> {
  const res = await postJson(
    fetchImpl,
    "/api/agent/step",
    {
      ...(opts.extraBody || {}),
      workspaceId: opts.workspaceId,
      mode: opts.mode,
      messages: opts.history.map((m) => ({
        role: m.role,
        content: m.content,
        ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
        ...(Array.isArray(m.imageDataUrls) && m.imageDataUrls.length > 0 ? { imageDataUrls: m.imageDataUrls } : {}),
      })),
      model: opts.model,
      systemInstruction: opts.systemInstruction,
    },
    opts.headers,
    opts.signal
  );
  if (!res.ok) throw new Error(await readApiError(res, "The AI request failed."));
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream") || !res.body) {
    throw new Error("The server did not stream a reply. Restart the app and try again.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  let done: StepResult | null = null;
  let lastDraftAt = 0;

  const handle = (line: string) => {
    const l = line.trim();
    if (!l.startsWith("data:")) return;
    let ev: any;
    try {
      ev = JSON.parse(l.slice(5).trim());
    } catch {
      return;
    }
    if (ev.type === "delta" && typeof ev.text === "string") {
      accumulated += ev.text;
      const v = visibleStreamText(accumulated);
      opts.events.onAssistantDelta(v.visible, v.preparingAction);
      if (opts.events.onDraft && v.preparingAction && Date.now() - lastDraftAt > 120) {
        lastDraftAt = Date.now();
        const d = extractStreamingWrite(accumulated);
        if (d) opts.events.onDraft(d);
      }
    } else if (ev.type === "done") {
      if (opts.events.onDraft) {
        const d = extractStreamingWrite(String(ev.raw ?? accumulated));
        if (d) opts.events.onDraft(d);
      }
      done = {
        raw: String(ev.raw ?? accumulated),
        text: String(ev.text ?? ""),
        calls: Array.isArray(ev.calls) ? ev.calls : [],
        parseErrors: Array.isArray(ev.parseErrors) ? ev.parseErrors : [],
        modelUsed: ev.modelUsed,
        providerUsed: ev.providerUsed,
        truncated: Boolean(ev.truncated),
      };
    } else if (ev.type === "error") {
      throw new Error(String(ev.error || "The AI request failed."));
    }
  };

  while (true) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const l of lines) handle(l);
  }
  if (buffer.trim()) handle(buffer);

  if (!done) {
    if (opts.signal.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
    throw new Error("The connection closed before the AI finished. Check the provider and try again.");
  }
  return done;
}

function failText(tool: string, message: string): string {
  return `<tool_result tool="${tool}" args="" ok="false">\n${message}\n</tool_result>`;
}

async function executeCall(opts: RunAgentOptions, fetchImpl: typeof fetch, call: AgentCall): Promise<string> {
  const { events } = opts;
  events.onToolStart(call);
  let tr: any;
  try {
    const res = await postJson(fetchImpl, "/api/agent/tool", { workspaceId: opts.workspaceId, mode: opts.mode, call: { tool: call.tool, args: call.args } }, opts.headers, opts.signal);
    if (!res.ok) throw new Error(await readApiError(res, "Tool request failed."));
    tr = await res.json();
  } catch (e: any) {
    if (e?.name === "AbortError") throw e;
    const msg = e?.message || "Tool request failed.";
    events.onToolResult(call, { ok: false, message: msg });
    return failText(call.tool, msg);
  }

  if (!tr.needsApproval) {
    events.onToolResult(call, { ok: Boolean(tr.ok), message: String(tr.message ?? "") });
    return String(tr.resultText ?? failText(call.tool, String(tr.message ?? "No result.")));
  }

  const preview: ChangePreview = tr.preview;
  const decision: ApprovalDecision = opts.autoApprove() && preview.risk !== "high" ? "approve" : await events.onApprovalNeeded(call, preview);

  if (decision === "reject" || opts.signal.aborted) {
    let text: string;
    try {
      const r = await postJson(fetchImpl, "/api/agent/reject", { workspaceId: opts.workspaceId, actionId: preview.actionId, tool: call.tool, summary: preview.summary }, opts.headers);
      text = (await r.json()).resultText;
    } catch {
      text = failText(call.tool, "The user rejected this change; nothing was modified.");
    }
    events.onRejected(call, preview);
    return text;
  }

  try {
    const res = await postJson(fetchImpl, "/api/agent/apply", { workspaceId: opts.workspaceId, actionId: preview.actionId }, opts.headers);
    const data = await res.json();
    if (!data.ok) {
      events.onChangeApplied(call, preview, { ok: false, summary: data.error || "Could not apply the change." });
      return String(data.resultText ?? failText(call.tool, data.error || "Could not apply the change."));
    }
    events.onChangeApplied(call, preview, {
      ok: true,
      summary: data.result.summary,
      changeId: data.result.changeId,
      undoable: data.result.undoable,
      output: data.result.output,
      exitCode: data.result.exitCode,
    });
    return String(data.resultText);
  } catch (e: any) {
    const msg = e?.message || "Could not apply the change.";
    events.onChangeApplied(call, preview, { ok: false, summary: msg });
    return failText(call.tool, msg);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Self-driving: keep going when the model stalls instead of leaving the user to type "continue"
// ---------------------------------------------------------------------------------------------------------------------

export interface Continuation {
  /** Short label shown to the user. */
  label: string;
  /** Message sent to the model as the next user turn. */
  message: string;
}

const lastParagraph = (text: string): string => {
  const parts = text.replace(/```[\s\S]*?```/g, " ").trim().split(/\n\s*\n/);
  return (parts[parts.length - 1] || "").trim();
};

/** The reply ends by announcing an action ("Let me update the file now.") instead of doing it. */
export function announcesUnfinishedAction(text: string): boolean {
  const last = lastParagraph(text);
  if (!last || last.length > 500 || /\?\s*$/.test(last)) return false;
  // look at the last sentence only
  const sentences = last.split(/(?<=[.!:])\s+/);
  const tail = (sentences[sentences.length - 1] || last).trim();
  if (/\b(let me know|i will not|i won'?t|i will never|i('|’)ll not|i can'?t|i cannot)\b/i.test(tail)) return false;
  return /\b(let me (?!know)|i(?:'|’)ll\b|i will\b|i am going to\b|i(?:'|’)m going to\b|now i(?:'|’)ll\b|next,? i\b|first,? i(?:'|’)ll\b|going to (?:create|write|update|edit|fix|add|run|read|check|look))/i.test(tail);
}

/** The reply contains a checklist with unfinished items. */
export function hasOpenChecklist(text: string): boolean {
  return /^\s*(?:[-*]\s*)?\[ \]\s+\S/m.test(text);
}

/**
 * Decide whether an agent reply that contains NO tool calls is really finished.
 * Returns null when it is (or when we cannot tell, so we never nag), otherwise the nudge to send.
 */
export function needsContinuation(
  reply: { text: string; truncated: boolean },
  previousFeedback: string,
  alreadyNudgedAbout: Set<string>
): Continuation | null {
  const text = reply.text.trim();

  if (reply.truncated && !alreadyNudgedAbout.has("truncated")) {
    alreadyNudgedAbout.add("truncated");
    return {
      label: "the reply was cut off",
      message:
        "Your last reply was cut off before it finished. Continue exactly where you stopped. If you were writing a file, send it again in smaller pieces (for example several edit_file blocks or separate files) and close every block.",
    };
  }

  if (announcesUnfinishedAction(text) || hasOpenChecklist(text)) {
    return {
      label: "the AI said what it will do but did not do it yet",
      message:
        "Do not describe what you are about to do: do it now. Send the next tool call (read, edit, write or run) immediately. When every part of the task is really finished, reply with a short summary and no tool call.",
    };
  }

  const rejected = /REJECTED/.test(previousFeedback);
  const hadError = /ok="false"/.test(previousFeedback);
  if (hadError && !rejected && !alreadyNudgedAbout.has("error") && /\b(sorry|unable|cannot|can ?not|can'?t|could not|couldn'?t|failed|error|not possible)\b/i.test(text) && !/\?\s*$/.test(text)) {
    alreadyNudgedAbout.add("error");
    return {
      label: "a tool failed and the AI stopped",
      message:
        "A tool call failed, but do not give up yet. Read the error, look at the file or folder again, and try a different approach (a smaller edit, another path, another command). Only stop if the task is truly impossible, and then explain exactly why.",
    };
  }

  return null;
}

export async function runAgentLoop(opts: RunAgentOptions): Promise<RunAgentResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const maxSteps = opts.maxSteps ?? 40;
  const maxNudges = opts.maxNudges ?? 4;
  const { events, history } = opts;
  let nudges = 0;
  let lastFeedback = "";
  const nudgedAbout = new Set<string>();
  const callCounts = new Map<string, number>();

  if (opts.userText !== null) history.push({ role: "user", content: opts.userText });

  for (let step = 1; step <= maxSteps; step++) {
    if (opts.signal.aborted) return { steps: step - 1, finished: false, stoppedBy: "abort" };
    events.onAssistantStart();

    let r: StepResult;
    try {
      r = await streamStep(opts, fetchImpl);
    } catch (e: any) {
      if (e?.name === "AbortError" || opts.signal.aborted) return { steps: step, finished: false, stoppedBy: "abort" };
      return { steps: step, finished: false, stoppedBy: "error", error: e?.message || "The AI request failed." };
    }

    history.push({ role: "assistant", content: r.raw });
    events.onAssistantDone({ text: r.text, raw: r.raw, calls: r.calls, modelUsed: r.modelUsed, providerUsed: r.providerUsed, truncated: r.truncated });

    const feedback: string[] = r.parseErrors.map((m) => failText("parse", m));
    if (r.calls.length === 0 && feedback.length === 0) {
      // In Agent mode the model sometimes stops after announcing a step, after a failed tool, or when its reply was cut off.
      const again =
        opts.mode === "agent" && opts.workspaceId && nudges < maxNudges
          ? needsContinuation({ text: r.text, truncated: r.truncated }, lastFeedback, nudgedAbout)
          : null;
      if (!again) return { steps: step, finished: true, stoppedBy: "done" };
      nudges++;
      events.onNotice(`Continuing automatically: ${again.label}.`);
      events.onToolResults?.(again.message);
      history.push({ role: "user", content: again.message });
      continue;
    }

    try {
      for (const call of r.calls) {
        if (opts.signal.aborted) return { steps: step, finished: false, stoppedBy: "abort" };
        let out = await executeCall(opts, fetchImpl, call);
        // Stuck-in-a-loop guard: the same call again and again is never going to give a different answer.
        const key = `${call.tool}|${JSON.stringify(call.args).slice(0, 400)}`;
        const n = (callCounts.get(key) ?? 0) + 1;
        callCounts.set(key, n);
        if (n >= 3 || (n >= 2 && /ok="false"/.test(out))) {
          out += `\n[Note from the app: you have already run this exact call ${n} times${/ok="false"/.test(out) ? " and it failed" : ""}. Do not repeat it. Use what you already know, or try a different approach.]`;
        }
        feedback.push(out);
      }
    } catch (e: any) {
      if (e?.name === "AbortError" || opts.signal.aborted) return { steps: step, finished: false, stoppedBy: "abort" };
      return { steps: step, finished: false, stoppedBy: "error", error: e?.message || "A tool failed." };
    }
    const feedbackText = feedback.join("\n\n");
    lastFeedback = feedbackText;
    events.onToolResults?.(feedbackText);
    history.push({ role: "user", content: feedbackText });
  }

  events.onNotice(`Stopped after ${maxSteps} steps. Send a message such as "continue" and the agent will carry on where it stopped.`);
  return { steps: maxSteps, finished: false, stoppedBy: "step-limit" };
}
