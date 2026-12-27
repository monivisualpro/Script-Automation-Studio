import test from "node:test";
import assert from "node:assert/strict";
import { detectReferences, isLinkComplete } from "../src/lib/pasteDetect.ts";

const paths = (t: string) => detectReferences(t).paths.map((p) => p.raw);
const urls = (t: string) => detectReferences(t).urls.map((u) => u.url);

test("Windows drive paths: bare, with spaces, followed by a request, and in the middle of a sentence", () => {
  assert.deepEqual(paths("C:\\Users\\Me\\my-app"), ["C:\\Users\\Me\\my-app"]);
  assert.deepEqual(paths("D:/Projects/site"), ["D:/Projects/site"]);
  assert.deepEqual(paths("C:\\Users\\Me\\My Projects\\web app"), ["C:\\Users\\Me\\My Projects\\web app"]);
  assert.deepEqual(paths("fix the bug in C:\\work\\api please"), ["C:\\work\\api please"], "runs to end of line; the server trims trailing words");
  assert.deepEqual(paths("see C:\\a\\b\nand also D:\\c"), ["C:\\a\\b", "D:\\c"]);
});

test("quoted paths keep their spaces and drop the quotes", () => {
  assert.deepEqual(detectReferences('open "C:\\My Files\\app" now').paths, [{ raw: "C:\\My Files\\app", quoted: true }]);
  assert.deepEqual(detectReferences("use '/home/me/my app' for it").paths, [{ raw: "/home/me/my app", quoted: true }]);
  assert.deepEqual(paths("check `~/code/site`"), ["~/code/site"]);
});

test("UNC shares and file:// URLs", () => {
  assert.deepEqual(paths("\\\\nas\\share\\docs"), ["\\\\nas\\share\\docs"]);
  assert.deepEqual(paths("file:///C:/Users/Me/app"), ["file:///C:/Users/Me/app"]);
  assert.deepEqual(paths("file:///home/me/app"), ["file:///home/me/app"]);
});

test("POSIX absolute and ~/ paths", () => {
  assert.deepEqual(paths("/home/me/project"), ["/home/me/project"]);
  assert.deepEqual(paths("/Users/me/Documents/My Site"), ["/Users/me/Documents/My Site"]);
  assert.deepEqual(paths("~/code/app"), ["~/code/app"]);
  assert.deepEqual(paths("look at /mnt/c/Users/me/app."), ["/mnt/c/Users/me/app."]);
  assert.deepEqual(paths("/tmp"), ["/tmp"], "well-known single-segment roots are allowed");
});

test("ordinary text never looks like a path", () => {
  for (const t of [
    "and/or", "either/or choice", "dates like 1/2/2024", "a/b/c", "https://example.com/a/b", "http://x.io/docs/guide",
    "use // for comments", "x = a / b", "100% / 2", "the ratio 3/4", "foo.bar/baz", "C:", "e.g.", "/", "//", "ssh://host/path/x",
    "Mon/Tue", "path is relative/dir", "TODO: fix", "mailto:a@b.co", "a:/b",
  ]) {
    assert.deepEqual(paths(t), [], JSON.stringify(t));
  }
});

test("a single unknown segment is not enough ('/foo' could be anything), two segments are", () => {
  assert.deepEqual(paths("go to /foo now"), []);
  assert.deepEqual(paths("go to /foo/bar now"), ["/foo/bar now"]);
});

test("URLs: trailing punctuation, balanced parens, several links, dedupe, cap", () => {
  assert.deepEqual(urls("see https://example.com/docs."), ["https://example.com/docs"]);
  assert.deepEqual(urls("(read https://en.wikipedia.org/wiki/Foo_(bar))"), ["https://en.wikipedia.org/wiki/Foo_(bar)"]);
  assert.deepEqual(urls("a https://a.com/x, b https://b.com/y; c https://a.com/x"), ["https://a.com/x", "https://b.com/y"]);
  assert.deepEqual(urls("**https://a.com/bold**"), ["https://a.com/bold"]);
  assert.equal(urls(Array.from({ length: 9 }, (_, i) => `https://s${i}.com/p`).join(" ")).length, 4);
  assert.deepEqual(urls("HTTP://EXAMPLE.COM/X"), ["HTTP://EXAMPLE.COM/X"]);
});

test("local and private links are ignored (the server would refuse them anyway)", () => {
  for (const u of ["http://localhost:3000/x", "http://127.0.0.1/a", "http://192.168.1.5/admin", "http://10.0.0.1/", "http://169.254.169.254/latest", "http://172.20.0.3/x", "http://[::1]/x"]) {
    assert.deepEqual(urls(u), [], u);
  }
  assert.deepEqual(urls("https://172.200.0.1/public"), ["https://172.200.0.1/public"]);
});

test("a URL's own path is not also reported as a folder; mixed messages report both kinds", () => {
  const r = detectReferences("compare /home/me/app with https://example.com/home/me/app and C:\\x\\y");
  assert.deepEqual(r.urls.map((u) => u.url), ["https://example.com/home/me/app"]);
  assert.ok(r.paths.some((p) => p.raw.startsWith("/home/me/app")));
  assert.ok(r.paths.some((p) => p.raw.startsWith("C:\\x\\y")));
  assert.equal(r.paths.some((p) => p.raw.startsWith("/home/me/app") && p.raw.includes("example")), false);
});

test("limits: empty, huge and path-flood inputs are safe", () => {
  assert.deepEqual(detectReferences(""), { paths: [], urls: [] });
  assert.deepEqual(detectReferences("x".repeat(30000)), { paths: [], urls: [] });
  const flood = Array.from({ length: 50 }, (_, i) => `/data/p${i}/x`).join("\n");
  assert.equal(detectReferences(flood).paths.length, 4);
  const t0 = Date.now();
  detectReferences("/a".repeat(5000) + " " + "C:\\".repeat(2000));
  assert.ok(Date.now() - t0 < 1000, "no catastrophic backtracking");
});

test("isLinkComplete: a link still being typed at the end of the text is not fetched, unless it was just pasted", () => {
  assert.equal(isLinkComplete("see https://exa", "https://exa", false), false);
  assert.equal(isLinkComplete("see https://example.com", "https://example.com", true), true);
  assert.equal(isLinkComplete("see https://example.com and more", "https://example.com", false), true);
  assert.equal(isLinkComplete("nothing", "https://example.com", true), false);
});
