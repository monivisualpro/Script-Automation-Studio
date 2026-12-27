/**
 * REST routes for the Agent Workbench (folder access, agent steps, approvals, undo).
 * server.ts passes in the pieces it owns (auth, provider execution) so this module stays decoupled.
 */
import fs from "node:fs";
import path from "node:path";
import type express from "express";
import crypto from "node:crypto";
import { createWorkspaceManager, pickFolderNative, WorkspaceError, type WorkspaceManager } from "./workspace.ts";
import {
  buildSystemPrompt,
  formatToolResult,
  parseToolCalls,
  summarizeArgs,
  trimConversation,
  TOOL_KIND,
  type ParsedCall,
  type ToolName,
} from "./agentProtocol.ts";
import { asBool, asString, runReadTool, toChangeRequest } from "./agentTools.ts";
import { fetchPage, WebFetchError, type FetchedPage } from "./webFetch.ts";
import { buildSkillsPromptForAgent, type SkillInfo } from "./skillsLibrary.ts";

export interface AgentRouteDeps {
  verifyUserAuth: express.RequestHandler;
  /** Validates the request body + resolves provider config (same as the chat routes). */
  prepareChatWorkspacePayload: (req: any) => Promise<{ providerConfig: any; messages: any[]; model: string; temperature: number }>;
  executeMultiProviderChatStream: (options: any, callbacks: { onDelta: (t: string) => void }) => Promise<any>;
  formatProviderErrorMessage: (provider: string, error: any) => string;
  logSafeError: (label: string, err: unknown) => void;
  /** True when the server listens beyond this PC (HOST=0.0.0.0). The agent can edit files, so it stays off then. */
  networkExposed: boolean;
  /** Test hooks: where to keep registry/checkpoints, and which folder is "the software". */
  dataDir?: string;
  appRoot?: string | null;
  fetchPageImpl?: (url: string) => Promise<FetchedPage>;
  /** Installed skills (Skills library + linked folders). The AI sees their names and loads them with read_skill. */
  getSkills?: () => SkillInfo[];
}

function safeSkills(deps: AgentRouteDeps): SkillInfo[] {
  try {
    return deps.getSkills ? deps.getSkills() : [];
  } catch {
    return []; // a broken skills folder must never break the agent
  }
}

/** Finds this app's own folder (source checkout or packaged app) so the AI can read the software's code. */
export function resolveAppRoot(): string | null {
  const candidates: string[] = [process.cwd()];
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dn = typeof __dirname !== "undefined" ? (__dirname as string) : "";
    if (dn) candidates.push(path.resolve(dn, ".."), dn);
  } catch {
    // ESM: __dirname is not defined
  }
  for (const c of candidates) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(c, "package.json"), "utf8"));
      if (pkg?.name === "script-automation-studio") return c;
    } catch {
      // not it
    }
  }
  return null;
}


/**
 * CSP for previewed pages. `sandbox` gives them an opaque origin (no access to this app's storage/API, even when the
 * URL is opened directly in a tab); scripts, forms and modals still work so HTML demos behave normally.
 */
export const PREVIEW_CSP = [
  "sandbox allow-scripts allow-forms allow-modals allow-popups",
  "default-src 'self' data: blob: https: 'unsafe-inline' 'unsafe-eval'",
  "connect-src https: wss: data: blob:",
  "object-src 'none'",
  "frame-ancestors 'self'",
].join("; ");

const MAX_SNIPPET_BYTES = 2 * 1024 * 1024;
const MAX_SNIPPETS = 40;
const SNIPPET_TTL_MS = 2 * 60 * 60 * 1000;

export function registerAgentRoutes(app: express.Express, deps: AgentRouteDeps): WorkspaceManager {
  const dataDir = deps.dataDir ?? path.resolve(process.cwd(), "local-engine");
  const mgr = createWorkspaceManager({ dataDir, appRoot: deps.appRoot !== undefined ? deps.appRoot : resolveAppRoot() });
  let picking = false;

  // File access must never be reachable by other machines: block it when the server is network-exposed.
  app.use(["/api/workspaces", "/api/agent", "/api/preview"], (_req, res, next) => {
    if (deps.networkExposed && process.env.AGENT_ALLOW_NETWORK !== "true") {
      return res.status(403).json({
        error:
          "The Agent Workbench is disabled because the server is reachable from the network (HOST is not 127.0.0.1). It can edit files and has no login. Set AGENT_ALLOW_NETWORK=true only if you understand the risk.",
      });
    }
    return next();
  });

  const fail = (res: express.Response, e: unknown) => {
    if (e instanceof WorkspaceError) return res.status(e.status).json({ error: e.message });
    deps.logSafeError("Agent route error:", e);
    return res.status(500).json({ error: "Unexpected error: " + ((e as any)?.message || "unknown") });
  };

  // ---- workspaces --------------------------------------------------------------------------------------------------

  app.get("/api/workspaces", (_req, res) => {
    try {
      res.json({ workspaces: mgr.list() });
    } catch (e) {
      fail(res, e);
    }
  });

  app.post("/api/workspaces/link", (req, res) => {
    try {
      const ws = mgr.link(asString(req.body?.path), asString(req.body?.name) || undefined);
      res.json({ workspace: ws });
    } catch (e) {
      fail(res, e);
    }
  });

  /** What is this pasted path? (folder / file / missing / blocked / already inside a linked folder) */
  app.post("/api/workspaces/inspect-path", (req, res) => {
    try {
      const raw = asString(req.body?.path);
      if (!raw || raw.length > 1500) return res.json({ exists: false });
      res.json(mgr.inspectPath(raw, asBool(req.body?.shorten)));
    } catch (e) {
      fail(res, e);
    }
  });

  /** "@" mentions: search files and folders in the linked folder. */
  app.get("/api/workspaces/:id/find", (req, res) => {
    try {
      res.json({ results: mgr.quickFind(req.params.id, asString(req.query.q), 12) });
    } catch (e) {
      fail(res, e);
    }
  });

  app.post("/api/workspaces/pick-folder", async (_req, res) => {
    if (picking) return res.status(409).json({ error: "A folder dialog is already open." });
    picking = true;
    try {
      const chosen = await pickFolderNative();
      if (!chosen) return res.json({ cancelled: true });
      res.json({ workspace: mgr.link(chosen) });
    } catch (e) {
      fail(res, e);
    } finally {
      picking = false;
    }
  });

  app.post("/api/workspaces/upload/init", (req, res) => {
    try {
      res.json({ workspace: mgr.createUploadWorkspace(asString(req.body?.name, "Uploaded folder")) });
    } catch (e) {
      fail(res, e);
    }
  });

  app.post("/api/workspaces/:id/upload", (req, res) => {
    try {
      const files = Array.isArray(req.body?.files) ? req.body.files.slice(0, 500) : [];
      res.json(mgr.writeUploadFiles(req.params.id, files));
    } catch (e) {
      fail(res, e);
    }
  });

  app.post("/api/workspaces/:id/settings", (req, res) => {
    try {
      const patch: { name?: string; readOnly?: boolean; allowCommands?: boolean } = {};
      if (typeof req.body?.name === "string") patch.name = req.body.name;
      if (typeof req.body?.readOnly === "boolean") patch.readOnly = req.body.readOnly;
      if (typeof req.body?.allowCommands === "boolean") patch.allowCommands = req.body.allowCommands;
      res.json({ workspace: mgr.updateSettings(req.params.id, patch) });
    } catch (e) {
      fail(res, e);
    }
  });

  app.post("/api/workspaces/:id/remove", (req, res) => {
    try {
      mgr.unlink(req.params.id, asBool(req.body?.deleteFiles));
      res.json({ ok: true });
    } catch (e) {
      fail(res, e);
    }
  });

  app.get("/api/workspaces/:id/tree", (req, res) => {
    try {
      const rel = asString(req.query.path, ".");
      const listing = mgr.listEntries(req.params.id, rel);
      res.json(rel === "." || rel === "" ? { ...listing, branch: mgr.gitBranch(req.params.id) } : listing);
    } catch (e) {
      fail(res, e);
    }
  });

  app.get("/api/workspaces/:id/file", (req, res) => {
    try {
      const r = mgr.readFile(req.params.id, asString(req.query.path), { maxChars: 120_000, maxLines: 3000 });
      res.json({ path: r.path, content: r.content, totalLines: r.totalLines, truncated: r.truncated });
    } catch (e) {
      fail(res, e);
    }
  });

  app.get("/api/workspaces/:id/changes", (req, res) => {
    try {
      res.json({ changes: mgr.listChanges(req.params.id) });
    } catch (e) {
      fail(res, e);
    }
  });

  app.post("/api/workspaces/:id/undo", (req, res) => {
    try {
      res.json(mgr.undoChange(req.params.id, asString(req.body?.changeId), asBool(req.body?.force)));
    } catch (e) {
      fail(res, e);
    }
  });


  // ---- live preview ------------------------------------------------------------------------------------------------

  const snippets = new Map<string, { html: string; ts: number }>();
  const sendPreview = (res: express.Response, mime: string, data: Buffer | string) => {
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Security-Policy", PREVIEW_CSP);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.status(200);
    (res as any).end(data);
  };

  /** Files of a linked folder, served so relative CSS/JS/images in an HTML page work inside the preview frame. */
  app.get("/api/workspaces/:id/raw/*", (req, res) => {
    try {
      const rel = asString((req.params as any)[0]);
      const { data, mime } = mgr.readRaw(req.params.id, rel);
      sendPreview(res, mime, data);
    } catch (e) {
      if (e instanceof WorkspaceError) return res.status(e.status).type("text/plain").send(e.message);
      fail(res, e);
    }
  });

  /** Unsaved HTML (a chat code block or the AI's draft) held in memory so it can be framed with the same sandbox. */
  app.post("/api/preview/snippet", (req, res) => {
    try {
      const html = asString(req.body?.html);
      if (Buffer.byteLength(html, "utf8") > MAX_SNIPPET_BYTES) throw new WorkspaceError("Preview content is too large (limit 2 MB).", 413);
      const now = Date.now();
      for (const [k, v] of snippets) if (now - v.ts > SNIPPET_TTL_MS) snippets.delete(k);
      let token = asString(req.body?.token);
      if (!/^[a-f0-9]{16}$/.test(token) || !snippets.has(token)) token = crypto.randomBytes(8).toString("hex");
      snippets.set(token, { html, ts: now });
      while (snippets.size > MAX_SNIPPETS) snippets.delete(snippets.keys().next().value as string);
      res.json({ token, url: `/api/preview/snippet/${token}` });
    } catch (e) {
      fail(res, e);
    }
  });

  app.get("/api/preview/snippet/:token", (req, res) => {
    const item = snippets.get(req.params.token);
    if (!item) return res.status(404).type("text/plain").send("This preview expired. Re-open it from the chat.");
    sendPreview(res, "text/html; charset=utf-8", item.html);
  });

  // ---- agent step (streams the model's reply, then returns the parsed tool calls) ------------------------------------

  app.post("/api/agent/step", deps.verifyUserAuth, async (req: any, res) => {
    const abortController = new AbortController();
    // res (not req) "close": the request emits "close" as soon as its body is read.
    res.on("close", () => {
      if (!res.writableEnded) abortController.abort();
    });

    try {
      const mode: "chat" | "agent" = req.body?.mode === "agent" ? "agent" : "chat";
      const wsId = asString(req.body?.workspaceId);
      const ws = wsId ? mgr.get(wsId) : null;
      const { providerConfig, messages, model, temperature } = await deps.prepareChatWorkspacePayload(req);

      const compact = providerConfig?.provider === "local";
      const system = buildSystemPrompt({
        mode,
        workspace: ws ? { name: ws.name, kind: ws.kind, readOnly: ws.readOnly, allowCommands: ws.allowCommands } : null,
        projectMap: ws ? mgr.projectMap(ws.id, compact ? 1500 : 6000) : undefined,
        userInstruction: asString(req.body?.systemInstruction),
        compact,
        skillsPrompt: deps.getSkills ? buildSkillsPromptForAgent(safeSkills(deps), { compact }) : "",
      });
      // local models: a bit more history than before (a 14B model at 8k context easily holds ~16k characters of conversation)
      const history = trimConversation(messages, compact ? 14_000 : 120_000);

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();
      const send = (payload: Record<string, any>) => {
        if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      const result = await deps.executeMultiProviderChatStream(
        {
          messages: history,
          systemInstruction: system,
          model,
          temperature: typeof req.body?.temperature === "number" ? temperature : 0.3,
          userAiClient: req.userAiClient,
          providerConfig,
          fallbackApiKey: req.userApiKey,
          signal: abortController.signal,
          // local models default to 2048 output tokens, which cuts file writes in half
          maxTokens: compact ? 4096 : undefined,
        },
        { onDelta: (text) => send({ type: "delta", text }) }
      );

      const raw: string = result.text || "";
      if (!raw.trim()) {
        send({
          type: "error",
          error:
            result.finishReason === "length" || result.finishReason === "MAX_TOKENS"
              ? "The model used its whole token budget without producing visible text (common with reasoning models). Try a shorter request or a non-reasoning model."
              : "The model returned an empty response. Check the selected model, then try again.",
        });
        return res.end();
      }

      const parsed = parseToolCalls(raw);
      send({
        type: "done",
        raw,
        text: parsed.text,
        calls: parsed.calls.map((c, i) => ({ id: `c${i}`, tool: c.tool, kind: TOOL_KIND[c.tool], args: c.args, summary: summarizeArgs(c) })),
        parseErrors: parsed.errors,
        providerUsed: result.providerUsed,
        modelUsed: result.modelUsed,
        truncated: Boolean(result.truncated),
      });
      res.end();
    } catch (error: any) {
      if (abortController.signal.aborted) {
        if (!res.writableEnded) res.end();
        return;
      }
      if (error instanceof WorkspaceError) {
        if (!res.headersSent) return res.status(error.status).json({ error: error.message });
      }
      const provider = req.providerConfig?.provider || "gemini";
      const friendly = error?.statusCode ? error.message : deps.formatProviderErrorMessage(provider, error);
      if (!res.headersSent) return res.status(error?.statusCode || 500).json({ error: friendly });
      deps.logSafeError("Error in /api/agent/step:", error);
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: "error", error: friendly })}\n\n`);
        res.end();
      }
    }
  });

  // ---- run one tool call (reads run immediately; changes return a preview that must be approved) ---------------------

  /** Pre-fetch a link the user pasted, so it can be attached to their message as context. */
  app.post("/api/agent/fetch-url", async (req, res) => {
    try {
      const page = await (deps.fetchPageImpl ?? fetchPage)(asString(req.body?.url));
      res.json({ ok: true, url: page.url, finalUrl: page.finalUrl, title: page.title, text: page.text, truncated: page.truncated, contentType: page.contentType });
    } catch (e: any) {
      if (e instanceof WebFetchError) return res.status(e.status).json({ error: e.message });
      fail(res, e);
    }
  });

  app.post("/api/agent/tool", async (req, res) => {
    try {
      const mode: "chat" | "agent" = req.body?.mode === "agent" ? "agent" : "chat";
      const rawTool = asString(req.body?.call?.tool) as ToolName;
      if (!(rawTool in TOOL_KIND)) return res.status(400).json({ error: "Unknown tool." });
      const call: ParsedCall = { tool: rawTool, args: (req.body?.call?.args && typeof req.body.call.args === "object" ? req.body.call.args : {}) };
      const kind = TOOL_KIND[call.tool];
      const label = summarizeArgs(call);
      const answer = (ok: boolean, text: string, extra: Record<string, any> = {}) =>
        res.json({ ok, kind, resultText: formatToolResult(call.tool, label, ok, text), message: text, ...extra });

      if (kind === "read") {
        const useApp = asString(call.args.workspace).toLowerCase() === "app";
        const requested = asString(req.body?.workspaceId);
        const wsId = useApp ? "app" : requested || "app";
        try {
          return answer(true, await runReadTool(mgr, wsId, call, deps.fetchPageImpl, deps.getSkills));
        } catch (e) {
          if (e instanceof WorkspaceError) return answer(false, e.message);
          throw e;
        }
      }

      if (mode !== "agent") {
        return answer(false, "Changes and commands are not allowed in Chat mode. Tell the user to switch to Agent mode if they want you to make changes.");
      }
      const wsId = asString(req.body?.workspaceId);
      if (!wsId) return answer(false, "No folder is linked, so there is nothing to change. Ask the user to link or attach a folder.");
      try {
        const preview = mgr.proposeChange(wsId, toChangeRequest(call));
        return res.json({ ok: true, kind, needsApproval: true, preview });
      } catch (e) {
        if (e instanceof WorkspaceError) return answer(false, e.message);
        throw e;
      }
    } catch (e) {
      fail(res, e);
    }
  });

  app.post("/api/agent/apply", async (req, res) => {
    try {
      const result = await mgr.applyChange(asString(req.body?.workspaceId), asString(req.body?.actionId));
      let body = result.summary + ".";
      if (result.tool === "run_command") {
        body = `${result.summary}.\n--- output ---\n${result.output ?? ""}`;
      }
      res.json({
        ok: true,
        result,
        resultText: formatToolResult(result.tool, result.summary, result.tool !== "run_command" || result.exitCode === 0, `${body}${result.tool === "run_command" ? "" : " The change was applied."}`),
      });
    } catch (e) {
      if (e instanceof WorkspaceError) {
        return res.json({ ok: false, error: e.message, resultText: formatToolResult("apply", "", false, e.message) });
      }
      fail(res, e);
    }
  });

  app.post("/api/agent/reject", (req, res) => {
    mgr.rejectChange(asString(req.body?.actionId));
    const tool = asString(req.body?.tool, "change");
    res.json({
      ok: true,
      resultText: formatToolResult(tool, asString(req.body?.summary), false, "The user REJECTED this change; nothing was modified. Do not retry the same change. Ask what they would prefer."),
    });
  });

  return mgr;
}
