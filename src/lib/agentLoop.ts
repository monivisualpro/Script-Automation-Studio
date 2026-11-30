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
  maxSteps?: number;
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

export async function runAgentLoop(opts: RunAgentOptions): Promise<RunAgentResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const maxSteps = opts.maxSteps ?? 25;
  const { events, history } = opts;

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
    if (r.calls.length === 0 && feedback.length === 0) return { steps: step, finished: true, stoppedBy: "done" };

    try {
      for (const call of r.calls) {
        if (opts.signal.aborted) return { steps: step, finished: false, stoppedBy: "abort" };
        feedback.push(await executeCall(opts, fetchImpl, call));
      }
    } catch (e: any) {
      if (e?.name === "AbortError" || opts.signal.aborted) return { steps: step, finished: false, stoppedBy: "abort" };
      return { steps: step, finished: false, stoppedBy: "error", error: e?.message || "A tool failed." };
    }
    const feedbackText = feedback.join("\n\n");
    events.onToolResults?.(feedbackText);
    history.push({ role: "user", content: feedbackText });
  }

  events.onNotice(`Stopped after ${maxSteps} steps. Send a message such as "continue" if the task is not finished.`);
  return { steps: maxSteps, finished: false, stoppedBy: "step-limit" };
}
