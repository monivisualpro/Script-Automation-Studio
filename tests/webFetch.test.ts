import test from "node:test";
import assert from "node:assert/strict";
import { fetchPage, htmlToText, WebFetchError } from "../server/webFetch.ts";

const okValidate = async (u: string) => ({ valid: true, sanitizedUrl: u });
const res = (body: string | Uint8Array, init: { status?: number; type?: string; headers?: Record<string, string> } = {}) =>
  new Response(body as any, { status: init.status ?? 200, headers: { "content-type": init.type ?? "text/html; charset=utf-8", ...(init.headers || {}) } });

test("htmlToText: headings, links, lists, code, tables; scripts/styles/nav removed; entities decoded", () => {
  const html = `<!doctype html><html><head><title>Docs &amp; Guide</title><style>.x{}</style></head><body>
  <nav><a href="/home">Home</a></nav>
  <main><h1>Getting <em>started</em></h1><p>Read the <a href="/api/ref">API reference</a> and <strong>never</strong> skip it.</p>
  <ul><li>First</li><li>Second &lt;tag&gt;</li></ul>
  <pre><code>npm install\nnpm test</code></pre><p>Use <code>run()</code> now.</p>
  <table><tr><th>Name</th><th>Qty</th></tr><tr><td>a</td><td>1</td></tr></table>
  <script>alert(1)</script><img src="x.png" alt="Diagram of flow"></main><footer>Copyright</footer></body></html>`.replace("<main>", "<main>" + "<p>filler text to make the main region long enough for detection.</p>".repeat(12));
  const { title, text } = htmlToText(html, "https://example.com/docs/");
  assert.equal(title, "Docs & Guide");
  assert.match(text, /^filler|# Getting _started_/m);
  assert.match(text, /\[API reference\]\(https:\/\/example\.com\/api\/ref\)/);
  assert.match(text, /\*\*never\*\*/);
  assert.match(text, /- First\n- Second <tag>/);
  assert.match(text, /```\nnpm install\nnpm test\n```/);
  assert.match(text, /`run\(\)`/);
  assert.match(text, /Name \| Qty/);
  assert.match(text, /\[image: Diagram of flow\]/);
  assert.doesNotMatch(text, /alert\(1\)|Copyright|\.x\{\}/);
});

test("htmlToText handles pages without <main> (drops nav/footer) and junk input", () => {
  const { text } = htmlToText("<body><nav>MENU</nav><h2>Hello</h2><p>World</p><footer>FOOT</footer></body>");
  assert.match(text, /## Hello/);
  assert.match(text, /World/);
  assert.doesNotMatch(text, /MENU|FOOT/);
  assert.deepEqual(htmlToText(""), { title: "", text: "" });
  assert.doesNotThrow(() => htmlToText("<<<>>><a href=><p"));
});

test("fetchPage: returns readable text, title and final URL", async () => {
  const p = await fetchPage("https://example.com/a", {
    validate: okValidate,
    fetchImpl: async () => res("<html><head><title>Hi</title></head><body><h1>Hello</h1><p>World</p></body></html>"),
  });
  assert.equal(p.title, "Hi");
  assert.match(p.text, /# Hello/);
  assert.equal(p.finalUrl, "https://example.com/a");
  assert.equal(p.contentType, "text/html");
});

test("fetchPage: plain text / JSON are returned as is", async () => {
  const p = await fetchPage("https://example.com/data.json", { validate: okValidate, fetchImpl: async () => res('{"a":1}', { type: "application/json" }) });
  assert.equal(p.text, '{"a":1}');
});

test("fetchPage: every redirect hop is validated (a redirect to a private address is refused)", async () => {
  const seen: string[] = [];
  const validate = async (u: string) => {
    seen.push(u);
    return u.includes("169.254.169.254") ? { valid: false, error: "Private address blocked" } : { valid: true, sanitizedUrl: u };
  };
  const fetchImpl = async (u: any) =>
    String(u) === "https://example.com/start"
      ? new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" } })
      : res("secret");
  await assert.rejects(() => fetchPage("https://example.com/start", { validate, fetchImpl: fetchImpl as any }), /Private address blocked/);
  assert.deepEqual(seen, ["https://example.com/start", "http://169.254.169.254/latest/meta-data"]);
});

test("fetchPage: follows a normal redirect, stops redirect loops", async () => {
  let n = 0;
  const ok = await fetchPage("https://a.com/x", {
    validate: okValidate,
    fetchImpl: (async (u: any) => (String(u).endsWith("/x") ? new Response(null, { status: 301, headers: { location: "/y" } }) : res("<p>done</p>"))) as any,
  });
  assert.equal(ok.finalUrl, "https://a.com/y");
  await assert.rejects(
    () => fetchPage("https://a.com/loop", { validate: okValidate, fetchImpl: (async () => (n++, new Response(null, { status: 302, headers: { location: "/loop" } }))) as any }),
    /too many times/
  );
});

test("fetchPage: errors are clear (404, binary types, empty page, network failure, timeout, bad scheme)", async () => {
  const get = (r: () => Response | Promise<Response>, over: any = {}) => fetchPage("https://e.com/", { validate: okValidate, fetchImpl: (async () => r()) as any, ...over });
  await assert.rejects(() => get(() => res("nf", { status: 404 })), (e: any) => e instanceof WebFetchError && e.status === 404 && /HTTP 404/.test(e.message));
  await assert.rejects(() => get(() => res(new Uint8Array([1, 2]), { type: "image/png" })), /image\/png/);
  await assert.rejects(() => get(() => res("<html><body><script>x</script></body></html>")), /no readable text/);
  await assert.rejects(() => fetchPage("https://e.com/", { validate: okValidate, fetchImpl: (async () => { throw Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } }); }) as any }), /ECONNREFUSED/);
  await assert.rejects(
    () => fetchPage("https://e.com/", { validate: okValidate, timeoutMs: 30, fetchImpl: ((_u: any, init: any) => new Promise((_r, rej) => init.signal.addEventListener("abort", () => rej(new Error("aborted"))))) as any }),
    /did not respond/
  );
  await assert.rejects(() => fetchPage("ftp://e.com/x", { validate: async (u) => ({ valid: true, sanitizedUrl: u }), fetchImpl: (async () => res("x")) as any }), /Only http and https/);
});

test("fetchPage: oversized pages are cut while streaming and flagged truncated", async () => {
  const big = "<p>" + "word ".repeat(400_000) + "</p>";
  const p = await fetchPage("https://e.com/", { validate: okValidate, maxBytes: 50_000, maxChars: 10_000, fetchImpl: (async () => res(big)) as any });
  assert.equal(p.truncated, true);
  assert.ok(p.text.length < 10_100);
  assert.match(p.text, /\[page truncated\]$/);
});

test("with the REAL validator, localhost / private / metadata addresses are refused", async () => {
  for (const u of ["http://localhost:3000/api/workspaces", "http://127.0.0.1/", "http://169.254.169.254/latest/meta-data", "http://[::1]/", "file:///etc/passwd", "http://10.0.0.5/admin"]) {
    await assert.rejects(() => fetchPage(u, { fetchImpl: (async () => res("should never be fetched")) as any }), (e: any) => e instanceof WebFetchError, u);
  }
});
