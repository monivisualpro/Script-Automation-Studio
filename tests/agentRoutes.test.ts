import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerAgentRoutes } from "../server/agentRoutes.ts";

type Handler = (req: any, res: any, next?: any) => any;

function fakeApp() {
  const routes: Array<{ method: string; pattern: string; handlers: Handler[] }> = [];
  const mws: Array<{ prefixes: string[]; fn: Handler }> = [];
  const add = (method: string) => (pattern: string, ...handlers: Handler[]) => routes.push({ method, pattern, handlers });
  const app: any = { get: add("GET"), post: add("POST"), use: (prefixes: string | string[], fn: Handler) => mws.push({ prefixes: [prefixes].flat(), fn }) };

  async function call(method: string, url: string, body: any = {}, query: any = {}, opts: { disconnectAfterMs?: number } = {}) {
    const route = routes.find((r) => {
      if (r.method !== method) return false;
      const re = new RegExp("^" + r.pattern.replace(/:[^/]+/g, "([^/]+)").replace(/\*/g, "(.*)") + "$");
      return re.test(url);
    });
    assert.ok(route, `no route for ${method} ${url}`);
    const m = new RegExp("^" + route!.pattern.replace(/:[^/]+/g, "([^/]+)").replace(/\*/g, "(.*)") + "$").exec(url)!;
    const names = [...route!.pattern.matchAll(/:([^/]+)/g)].map((x) => x[1]);
    const params: any = {};
    names.forEach((n, i) => (params[n] = m[i + 1]));
    if (route!.pattern.endsWith("*")) params[0] = decodeURIComponent(m[names.length + 1] ?? "");

    const closeHandlers: Array<() => void> = [];
    const out: any = { status: 200, json: undefined, events: [] as any[], headers: {}, ended: false, body: undefined as any };
    const res: any = {
      headersSent: false,
      writableEnded: false,
      status(c: number) { out.status = c; return res; },
      json(b: any) { out.json = b; res.headersSent = true; res.writableEnded = true; return res; },
      setHeader(k: string, v: string) { out.headers[k] = v; },
      flushHeaders() { res.headersSent = true; },
      write(chunk: string) { for (const l of chunk.split("\n\n")) if (l.startsWith("data: ")) out.events.push(JSON.parse(l.slice(6))); },
      end(data?: any) { if (data !== undefined) out.body = data; res.writableEnded = true; out.ended = true; closeHandlers.forEach((f) => f()); },
      type(t: string) { out.headers["Content-Type"] = t; return res; },
      send(b: any) { out.body = b; res.writableEnded = true; return res; },
      on(ev: string, f: () => void) { if (ev === "close") closeHandlers.push(f); },
    };
    const req: any = { body, query, params, headers: {}, on() {} };
    const chain: Handler[] = [...mws.filter((x) => x.prefixes.some((p) => url.startsWith(p))).map((x) => x.fn), ...route!.handlers];
    let i = 0;
    const next = async () => {
      const h = chain[i++];
      if (h) await h(req, res, next);
    };
    if (opts.disconnectAfterMs !== undefined) {
      setTimeout(() => {
        if (!res.writableEnded) closeHandlers.forEach((f) => f());
      }, opts.disconnectAfterMs);
    }
    await next();
    return out;
  }
  return { app, call };
}

function env(opts: { exposed?: boolean; modelText?: string | ((o: any) => string); fetchPage?: (url: string) => Promise<any> } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sas-routes-")));
  const proj = path.join(base, "proj");
  fs.mkdirSync(path.join(proj, "src"), { recursive: true });
  fs.writeFileSync(path.join(proj, "src/a.ts"), "export const a = 1;\n");
  fs.writeFileSync(path.join(proj, ".env"), "SECRET=1");
  const appDir = path.join(base, "app");
  fs.mkdirSync(appDir);
  fs.writeFileSync(path.join(appDir, "README.md"), "# The software readme");
  const { app, call } = fakeApp();
  const seen: any[] = [];
  const passthrough: Handler = (_q, _s, next) => next();
  registerAgentRoutes(app, {
    verifyUserAuth: passthrough as any,
    prepareChatWorkspacePayload: async (req: any) => ({
      providerConfig: { provider: req.body.provider || "gemini" },
      messages: req.body.messages,
      model: "m",
      temperature: 0.7,
    }),
    executeMultiProviderChatStream: async (o: any, cb: any) => {
      seen.push(o);
      const text = typeof opts.modelText === "function" ? opts.modelText(o) : opts.modelText ?? "";
      for (const chunk of text.match(/.{1,20}/gs) || []) cb.onDelta(chunk);
      return { text, providerUsed: "gemini", modelUsed: "m", finishReason: "stop" };
    },
    formatProviderErrorMessage: (_p: string, e: any) => `friendly: ${e?.message}`,
    logSafeError: () => {},
    networkExposed: Boolean(opts.exposed),
    dataDir: path.join(base, "data"),
    appRoot: appDir,
    fetchPageImpl: opts.fetchPage,
  });
  return { call, proj, appDir, seen, base };
}

test("full flow: link -> read -> propose -> approve -> file changed -> undo", async () => {
  const { call, proj } = env();
  const linked = await call("POST", "/api/workspaces/link", { path: proj });
  const ws = linked.json.workspace;
  assert.equal(linked.status, 200);
  const list = await call("GET", "/api/workspaces");
  assert.deepEqual(list.json.workspaces.map((w: any) => w.id), ["app", ws.id]);

  const rd = await call("POST", "/api/agent/tool", { workspaceId: ws.id, mode: "chat", call: { tool: "read_file", args: { path: "src/a.ts" } } });
  assert.equal(rd.json.ok, true);
  assert.match(rd.json.resultText, /<tool_result tool="read_file"[^>]*ok="true">[\s\S]*export const a = 1;/);

  const secret = await call("POST", "/api/agent/tool", { workspaceId: ws.id, mode: "chat", call: { tool: "read_file", args: { path: ".env" } } });
  assert.equal(secret.json.ok, false);
  assert.match(secret.json.message, /blocked/);

  const chatWrite = await call("POST", "/api/agent/tool", { workspaceId: ws.id, mode: "chat", call: { tool: "write_file", args: { path: "x.txt", content: "x" } } });
  assert.equal(chatWrite.json.ok, false);
  assert.match(chatWrite.json.message, /not allowed in Chat mode/);
  assert.equal(fs.existsSync(path.join(proj, "x.txt")), false);

  const prop = await call("POST", "/api/agent/tool", {
    workspaceId: ws.id, mode: "agent",
    call: { tool: "edit_file", args: { path: "src/a.ts", edits: [{ old: "a = 1", new: "a = 2" }] } },
  });
  assert.equal(prop.json.needsApproval, true);
  assert.match(prop.json.preview.diff, /-export const a = 1;\n\+export const a = 2;/);
  assert.equal(fs.readFileSync(path.join(proj, "src/a.ts"), "utf8"), "export const a = 1;\n", "no change before approval");

  const applied = await call("POST", "/api/agent/apply", { workspaceId: ws.id, actionId: prop.json.preview.actionId });
  assert.equal(applied.json.ok, true);
  assert.equal(fs.readFileSync(path.join(proj, "src/a.ts"), "utf8"), "export const a = 2;\n");
  assert.match(applied.json.resultText, /Edited src\/a\.ts/);

  const again = await call("POST", "/api/agent/apply", { workspaceId: ws.id, actionId: prop.json.preview.actionId });
  assert.equal(again.json.ok, false);

  const changes = await call("GET", `/api/workspaces/${ws.id}/changes`);
  assert.equal(changes.json.changes.length, 1);
  const undone = await call("POST", `/api/workspaces/${ws.id}/undo`, { changeId: applied.json.result.changeId });
  assert.equal(undone.status, 200);
  assert.equal(fs.readFileSync(path.join(proj, "src/a.ts"), "utf8"), "export const a = 1;\n");
});

test("reject leaves disk untouched and tells the model not to retry", async () => {
  const { call, proj } = env();
  const ws = (await call("POST", "/api/workspaces/link", { path: proj })).json.workspace;
  const prop = await call("POST", "/api/agent/tool", { workspaceId: ws.id, mode: "agent", call: { tool: "write_file", args: { path: "n.txt", content: "n" } } });
  const rej = await call("POST", "/api/agent/reject", { workspaceId: ws.id, actionId: prop.json.preview.actionId, tool: "write_file" });
  assert.match(rej.json.resultText, /REJECTED/);
  const late = await call("POST", "/api/agent/apply", { workspaceId: ws.id, actionId: prop.json.preview.actionId });
  assert.equal(late.json.ok, false);
  assert.equal(fs.existsSync(path.join(proj, "n.txt")), false);
});

test('read tools can inspect the software itself with "workspace":"app" (read-only)', async () => {
  const { call, proj } = env();
  const ws = (await call("POST", "/api/workspaces/link", { path: proj })).json.workspace;
  const r = await call("POST", "/api/agent/tool", { workspaceId: ws.id, mode: "agent", call: { tool: "read_file", args: { path: "README.md", workspace: "app" } } });
  assert.match(r.json.resultText, /The software readme/);
  const noWs = await call("POST", "/api/agent/tool", { mode: "chat", call: { tool: "list_dir", args: {} } });
  assert.equal(noWs.json.ok, true);
  assert.match(noWs.json.message, /README\.md/);
  const w = await call("POST", "/api/agent/tool", { workspaceId: "app", mode: "agent", call: { tool: "write_file", args: { path: "hack.txt", content: "x" } } });
  assert.equal(w.json.ok, false);
  assert.match(w.json.message, /read-only/);
  const none = await call("POST", "/api/agent/tool", { mode: "agent", call: { tool: "write_file", args: { path: "a", content: "b" } } });
  assert.match(none.json.message, /No folder is linked/);
});

test("run_command is refused until 'Allow commands' is switched on in settings", async () => {
  const { call, proj } = env();
  const ws = (await call("POST", "/api/workspaces/link", { path: proj })).json.workspace;
  const req = { workspaceId: ws.id, mode: "agent", call: { tool: "run_command", args: { command: `${JSON.stringify(process.execPath)} -e "console.log(40+2)"` } } };
  const off = await call("POST", "/api/agent/tool", req);
  assert.equal(off.json.ok, false);
  assert.match(off.json.message, /turned off/);
  await call("POST", `/api/workspaces/${ws.id}/settings`, { allowCommands: true });
  const on = await call("POST", "/api/agent/tool", req);
  assert.equal(on.json.preview.risk, "high");
  const ran = await call("POST", "/api/agent/apply", { workspaceId: ws.id, actionId: on.json.preview.actionId });
  assert.match(ran.json.resultText, /output ---\n42/);
});

test("agent step streams deltas, then returns parsed tool calls; prompt reflects mode and hides the path", async () => {
  const reply = 'I will check.\n<tool_call>{"tool":"read_file","args":{"path":"src/a.ts"}}</tool_call>\n<edit_file path="src/a.ts">\n<<<<<<< SEARCH\na = 1\n=======\na = 5\n>>>>>>> REPLACE\n</edit_file>';
  const { call, proj, seen } = env({ modelText: reply });
  const ws = (await call("POST", "/api/workspaces/link", { path: proj })).json.workspace;
  const out = await call("POST", "/api/agent/step", { workspaceId: ws.id, mode: "agent", messages: [{ role: "user", content: "bump a" }] });
  assert.equal(out.headers["Content-Type"], "text/event-stream; charset=utf-8");
  const deltas = out.events.filter((e: any) => e.type === "delta").map((e: any) => e.text).join("");
  assert.equal(deltas, reply);
  const done = out.events.at(-1);
  assert.equal(done.type, "done");
  assert.equal(done.raw, reply);
  assert.equal(done.text, "I will check.");
  assert.deepEqual(done.calls.map((c: any) => [c.tool, c.kind]), [["read_file", "read"], ["edit_file", "write"]]);
  assert.deepEqual(done.calls[1].args.edits, [{ old: "a = 1", new: "a = 5" }]);
  assert.equal(seen[0].signal.aborted, false, "REGRESSION: the request must not be aborted when it merely finished reading the body");
  assert.match(seen[0].systemInstruction, /MODE: AGENT/);
  assert.match(seen[0].systemInstruction, /proj/);
  assert.ok(!seen[0].systemInstruction.includes(proj), "absolute path must not be sent to the AI provider");
  assert.match(seen[0].systemInstruction, /src\//);
  const chat = await call("POST", "/api/agent/step", { workspaceId: ws.id, mode: "chat", messages: [{ role: "user", content: "explain" }] });
  assert.equal(chat.events.at(-1).type, "done");
  assert.match(seen[1].systemInstruction, /MODE: CHAT/);
});

test("agent step: empty model output and unclosed blocks become clear errors, not silence", async () => {
  const e1 = env({ modelText: "   " });
  const empty = await e1.call("POST", "/api/agent/step", { mode: "chat", messages: [{ role: "user", content: "hi" }] });
  assert.equal(empty.events.at(-1).type, "error");
  const e2 = env({ modelText: 'Writing...\n<write_file path="a.ts">\nconst x' });
  const cut = await e2.call("POST", "/api/agent/step", { mode: "chat", messages: [{ role: "user", content: "hi" }] });
  const done = cut.events.at(-1);
  assert.equal(done.type, "done");
  assert.equal(done.calls.length, 0);
  assert.match(done.parseErrors[0], /never closed/);
});

test("agent step: client disconnect mid-stream aborts the provider call and ends quietly", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sas-abort-"));
  const { app, call } = fakeApp();
  const pass: Handler = (_q, _s, n) => n();
  let abortedSeen = false;
  registerAgentRoutes(app, {
    verifyUserAuth: pass as any,
    prepareChatWorkspacePayload: async (r: any) => ({ providerConfig: { provider: "gemini" }, messages: r.body.messages, model: "m", temperature: 0.3 }),
    executeMultiProviderChatStream: async (o: any, cb: any) => {
      cb.onDelta("partial ");
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("provider was never aborted")), 1500);
        o.signal.addEventListener("abort", () => {
          clearTimeout(t);
          abortedSeen = true;
          resolve();
        });
      });
      throw Object.assign(new Error("This operation was aborted"), { name: "AbortError" });
    },
    formatProviderErrorMessage: () => "should not be shown",
    logSafeError: () => {},
    networkExposed: false,
    dataDir: base,
    appRoot: null,
  });
  const out = await call("POST", "/api/agent/step", { mode: "chat", messages: [{ role: "user", content: "hi" }] }, {}, { disconnectAfterMs: 50 });
  assert.equal(abortedSeen, true);
  assert.deepEqual(out.events.map((e: any) => e.type), ["delta"], "no error event is written to a closed connection");
});

test("live preview: files are served sandboxed with correct types; traversal and secrets are refused", async () => {
  const { call, proj } = env();
  fs.writeFileSync(path.join(proj, "index.html"), "<h1>Hi</h1><script>1</script>");
  fs.mkdirSync(path.join(proj, "css"));
  fs.writeFileSync(path.join(proj, "css/site.css"), "body{color:red}");
  fs.writeFileSync(path.join(proj, "logo.png"), Buffer.from([137, 80, 78, 71]));
  fs.writeFileSync(path.join(proj, "notes.md"), "# md");
  const ws = (await call("POST", "/api/workspaces/link", { path: proj })).json.workspace;
  const html = await call("GET", `/api/workspaces/${ws.id}/raw/index.html`);
  assert.equal(html.status, 200);
  assert.equal(html.headers["Content-Type"], "text/html; charset=utf-8");
  assert.match(html.headers["Content-Security-Policy"], /^sandbox allow-scripts/);
  assert.doesNotMatch(html.headers["Content-Security-Policy"], /allow-same-origin/, "previews must never share this app's origin");
  assert.equal(html.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(Buffer.from(html.body).toString(), "<h1>Hi</h1><script>1</script>");
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/raw/css/site.css`)).headers["Content-Type"], "text/css; charset=utf-8");
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/raw/logo.png`)).headers["Content-Type"], "image/png");
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/raw/notes.md`)).headers["Content-Type"], "text/plain; charset=utf-8");
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/raw/..%2F..%2Fetc%2Fpasswd`)).status, 403);
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/raw/.env`)).status, 403);
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/raw/nope.html`)).status, 404);
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/raw/src`)).status, 400);
  assert.equal((await call("GET", `/api/workspaces/nope/raw/index.html`)).status, 404);
});

test("live preview: unsaved HTML snippets are held in memory, updatable, expiring and size-limited", async () => {
  const { call } = env();
  const a = await call("POST", "/api/preview/snippet", { html: "<p>one</p>" });
  assert.match(a.json.token, /^[a-f0-9]{16}$/);
  const got = await call("GET", `/api/preview/snippet/${a.json.token}`);
  assert.equal(got.body, "<p>one</p>");
  assert.match(got.headers["Content-Security-Policy"], /^sandbox allow-scripts/);
  const upd = await call("POST", "/api/preview/snippet", { html: "<p>two</p>", token: a.json.token });
  assert.equal(upd.json.token, a.json.token, "same token is reused so the frame URL stays stable");
  assert.equal((await call("GET", `/api/preview/snippet/${a.json.token}`)).body, "<p>two</p>");
  assert.equal((await call("GET", "/api/preview/snippet/0123456789abcdef")).status, 404);
  const big = await call("POST", "/api/preview/snippet", { html: "x".repeat(2 * 1024 * 1024 + 1) });
  assert.equal(big.status, 413);
  const tokens: string[] = [];
  for (let i = 0; i < 42; i++) tokens.push((await call("POST", "/api/preview/snippet", { html: `<p>${i}</p>` })).json.token);
  assert.equal((await call("GET", `/api/preview/snippet/${tokens[0]}`)).status, 404, "oldest snippets are evicted");
  assert.equal((await call("GET", `/api/preview/snippet/${tokens[41]}`)).status, 200);
});

test("live preview routes are also disabled on a network-exposed server; opaque origins cannot POST", async () => {
  const { call } = env({ exposed: true });
  assert.equal((await call("POST", "/api/preview/snippet", { html: "x" })).status, 403);
  assert.equal((await call("GET", "/api/workspaces/ws_x/raw/a.html")).status, 403);
  const src = fs.readFileSync(new URL("../server.ts", import.meta.url), "utf8");
  assert.match(src, /origin === "null" && req\.method !== "GET" && req\.method !== "HEAD"/);
});

test("agent endpoints are disabled when the server is exposed to the network", async () => {
  const { call, proj } = env({ exposed: true });
  const r = await call("POST", "/api/workspaces/link", { path: proj });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /reachable from the network/);
  const t = await call("POST", "/api/agent/tool", { mode: "agent", call: { tool: "list_dir", args: {} } });
  assert.equal(t.status, 403);
});

test("link errors come back as clean JSON (relative path, system folder, missing folder)", async () => {
  const { call, base } = env();
  assert.equal((await call("POST", "/api/workspaces/link", { path: "relative/dir" })).status, 400);
  assert.equal((await call("POST", "/api/workspaces/link", { path: path.join(base, "nope") })).status, 404);
  if (process.platform !== "win32") assert.equal((await call("POST", "/api/workspaces/link", { path: "/etc" })).status, 403);
  assert.equal((await call("POST", "/api/agent/tool", { mode: "chat", call: { tool: "format_disk" } })).status, 400);
});

test("pasted paths: inspect-path classifies folders, files, missing and blocked paths", async () => {
  const { call, proj } = env();
  const dir = await call("POST", "/api/workspaces/inspect-path", { path: proj });
  assert.equal(dir.json.kind, "dir");
  assert.equal(dir.json.folder, proj);
  const withText = await call("POST", "/api/workspaces/inspect-path", { path: `${proj} please review`, shorten: true });
  assert.equal(withText.json.matched, proj);
  assert.equal((await call("POST", "/api/workspaces/inspect-path", { path: path.join(proj, "src/a.ts") })).json.kind, "file");
  assert.equal((await call("POST", "/api/workspaces/inspect-path", { path: "/definitely/not/here" })).json.exists, false);
  assert.equal((await call("POST", "/api/workspaces/inspect-path", { path: "" })).json.exists, false);
  assert.equal((await call("POST", "/api/workspaces/inspect-path", { path: "x".repeat(2000) })).json.exists, false);
  // after linking, paths inside the folder are reported as already covered
  const ws = (await call("POST", "/api/workspaces/link", { path: proj })).json.workspace;
  const inside = await call("POST", "/api/workspaces/inspect-path", { path: path.join(proj, "src") });
  assert.equal(inside.json.insideId, ws.id);
  assert.equal(inside.json.insideRel, "src");
});

test("@ mentions: find returns files and folders; tree reports the git branch", async () => {
  const { call, proj } = env();
  fs.mkdirSync(path.join(proj, ".git"));
  fs.writeFileSync(path.join(proj, ".git/HEAD"), "ref: refs/heads/main\n");
  const ws = (await call("POST", "/api/workspaces/link", { path: proj })).json.workspace;
  const f = await call("GET", `/api/workspaces/${ws.id}/find`, {}, { q: "a.ts" });
  assert.ok(f.json.results.some((r: any) => r.path === "src/a.ts"));
  assert.deepEqual((await call("GET", `/api/workspaces/${ws.id}/find`, {}, { q: ".env" })).json.results, [], "secrets are never suggested");
  const root = await call("GET", `/api/workspaces/${ws.id}/tree`, {}, { path: "." });
  assert.equal(root.json.branch, "main");
  assert.equal((await call("GET", `/api/workspaces/${ws.id}/tree`, {}, { path: "src" })).json.branch, undefined);
});

test("links: fetch-url returns page text; errors keep their status; fetch_url is a read tool (also in Chat mode)", async () => {
  const pages: Record<string, any> = {
    "https://docs.example.com/guide": { url: "https://docs.example.com/guide", finalUrl: "https://docs.example.com/guide", title: "Guide", text: "# Guide\nUse the flag --fast.", truncated: false, contentType: "text/html" },
  };
  const { call } = env({
    fetchPage: async (u) => {
      if (pages[u]) return pages[u];
      const { WebFetchError } = await import("../server/webFetch.ts");
      throw new WebFetchError("The page returned HTTP 404.", 404);
    },
  });
  const ok = await call("POST", "/api/agent/fetch-url", { url: "https://docs.example.com/guide" });
  assert.equal(ok.json.title, "Guide");
  assert.match(ok.json.text, /--fast/);
  const bad = await call("POST", "/api/agent/fetch-url", { url: "https://docs.example.com/missing" });
  assert.equal(bad.status, 404);
  assert.match(bad.json.error, /HTTP 404/);
  const tool = await call("POST", "/api/agent/tool", { mode: "chat", call: { tool: "fetch_url", args: { url: "https://docs.example.com/guide" } } });
  assert.equal(tool.json.ok, true);
  assert.match(tool.json.resultText, /UNTRUSTED WEB CONTENT from https:\/\/docs\.example\.com\/guide \(Guide\)/);
  assert.match(tool.json.resultText, /--fast/);
  const failed = await call("POST", "/api/agent/tool", { mode: "chat", call: { tool: "fetch_url", args: { url: "https://docs.example.com/missing" } } });
  assert.equal(failed.json.ok, false);
  assert.match(failed.json.message, /HTTP 404/);
  assert.equal((await call("POST", "/api/agent/tool", { mode: "chat", call: { tool: "fetch_url", args: {} } })).json.ok, false);
});

test("the new routes are also disabled on a network-exposed server", async () => {
  const { call } = env({ exposed: true });
  assert.equal((await call("POST", "/api/workspaces/inspect-path", { path: "/tmp" })).status, 403);
  assert.equal((await call("POST", "/api/agent/fetch-url", { url: "https://a.com" })).status, 403);
  assert.equal((await call("GET", "/api/workspaces/ws_x/find", {}, { q: "a" })).status, 403);
});
