import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerAgentRoutes } from "../../server/agentRoutes.ts";

type Handler = (req: any, res: any, next?: any) => any;

/**
 * Runs the REAL agent routes + workspace manager in memory and exposes them through a fetch()-compatible function,
 * so the browser-side agent loop can be tested end to end. Only the AI model is scripted.
 */
export function createFakeServer(modelScript: Array<string | ((ctx: { system: string; messages: any[] }) => string)>, opts: { fetchPage?: (url: string) => Promise<any>; getSkills?: () => any[] } = {}) {
  const routes: Array<{ method: string; pattern: string; handlers: Handler[] }> = [];
  const mws: Array<{ prefixes: string[]; fn: Handler }> = [];
  const add = (method: string) => (pattern: string, ...handlers: Handler[]) => routes.push({ method, pattern, handlers });
  const app: any = { get: add("GET"), post: add("POST"), use: (p: string | string[], fn: Handler) => mws.push({ prefixes: [p].flat(), fn }) };

  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sas-e2e-")));
  const proj = path.join(base, "proj");
  fs.mkdirSync(path.join(proj, "src"), { recursive: true });
  fs.writeFileSync(path.join(proj, "src/app.ts"), "export const greeting = 'hello';\n");
  fs.writeFileSync(path.join(proj, "README.md"), "# Demo\n");
  const calls: Array<{ url: string; body: any }> = [];
  const modelCalls: Array<{ system: string; messages: any[] }> = [];
  let modelIndex = 0;
  const pass: Handler = (_q, _s, n) => n();

  registerAgentRoutes(app, {
    verifyUserAuth: pass as any,
    prepareChatWorkspacePayload: async (req: any) => ({ providerConfig: { provider: "gemini" }, messages: req.body.messages, model: "m", temperature: 0.3 }),
    executeMultiProviderChatStream: async (o: any, cb: any) => {
      modelCalls.push({ system: o.systemInstruction, messages: o.messages });
      const step = modelScript[Math.min(modelIndex++, modelScript.length - 1)];
      const text = typeof step === "function" ? step({ system: o.systemInstruction, messages: o.messages }) : step;
      if (text === "__THROW__") throw Object.assign(new Error("Invalid API key"), { statusCode: 401 });
      for (const chunk of text.match(/.{1,25}/gs) || []) cb.onDelta(chunk);
      return { text, providerUsed: "gemini", modelUsed: "m", finishReason: "stop" };
    },
    formatProviderErrorMessage: (_p: string, e: any) => String(e?.message),
    logSafeError: () => {},
    networkExposed: false,
    dataDir: path.join(base, "data"),
    appRoot: null,
    fetchPageImpl: opts.fetchPage,
    getSkills: opts.getSkills,
  });

  async function dispatch(method: string, url: string, body: any): Promise<Response> {
    const route = routes.find((r) => r.method === method && new RegExp("^" + r.pattern.replace(/:[^/]+/g, "([^/]+)").replace(/\*/g, "(.*)") + "$").test(url));
    if (!route) return new Response(JSON.stringify({ error: "no route " + url }), { status: 404 });
    const m = new RegExp("^" + route.pattern.replace(/:[^/]+/g, "([^/]+)").replace(/\*/g, "(.*)") + "$").exec(url)!;
    const names = [...route.pattern.matchAll(/:([^/]+)/g)].map((x) => x[1]);
    const params: any = {};
    names.forEach((n, i) => (params[n] = m[i + 1]));
    const out: any = { status: 200, json: undefined, events: [] as any[], sse: false };
    const res: any = {
      headersSent: false, writableEnded: false,
      status(c: number) { out.status = c; return res; },
      json(b: any) { out.json = b; res.headersSent = true; res.writableEnded = true; return res; },
      setHeader(k: string, v: string) { if (/event-stream/.test(v)) out.sse = true; },
      flushHeaders() { res.headersSent = true; },
      write(chunk: string) { for (const l of chunk.split("\n\n")) if (l.startsWith("data: ")) out.events.push(l.slice(6)); },
      end() { res.writableEnded = true; },
      on() {},
    };
    const req: any = { body, query: {}, params, headers: {} };
    const chain = [...mws.filter((x) => x.prefixes.some((p) => url.startsWith(p))).map((x) => x.fn), ...route.handlers];
    let i = 0;
    const next = async () => { const h = chain[i++]; if (h) await h(req, res, next); };
    await next();
    if (out.sse) {
      const enc = new TextEncoder();
      const stream = new ReadableStream({ start(c) { for (const e of out.events) c.enqueue(enc.encode(`data: ${e}\n\n`)); c.close(); } });
      return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } });
    }
    return new Response(JSON.stringify(out.json), { status: out.status, headers: { "content-type": "application/json" } });
  }

  const fetchImpl = (async (input: any, init: any = {}) => {
    if (init.signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
    const body = init.body ? JSON.parse(init.body) : {};
    calls.push({ url: String(input), body });
    return dispatch(init.method || "GET", String(input), body);
  }) as typeof fetch;

  async function linkProject() {
    const r = await dispatch("POST", "/api/workspaces/link", { path: proj });
    return (await r.json()).workspace.id as string;
  }
  return { fetch: fetchImpl, proj, linkProject, calls, modelCalls, dispatch };
}
