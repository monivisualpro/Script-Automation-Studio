import test from "node:test";
import assert from "node:assert/strict";
import { contentKindOf, encodePath, isRenderable, rawUrl, resolveRelative } from "../src/lib/previewPaths.ts";

test("contentKindOf picks the right viewer", () => {
  assert.equal(contentKindOf("README.md"), "markdown");
  assert.equal(contentKindOf("docs/guide.MARKDOWN"), "markdown");
  assert.equal(contentKindOf("index.html"), "html");
  assert.equal(contentKindOf("a/b/page.HTM"), "html");
  assert.equal(contentKindOf("logo.svg"), "svg");
  for (const f of ["a.png", "a.JPG", "a.jpeg", "a.gif", "a.webp", "a.avif"]) assert.equal(contentKindOf(f), "image", f);
  for (const f of ["a.ts", "Makefile", "a.json", ".env.example", "noext"]) assert.equal(contentKindOf(f), "code", f);
  assert.equal(isRenderable("x.md"), true);
  assert.equal(isRenderable("x.ts"), false);
});

test("rawUrl encodes each segment but keeps the slashes", () => {
  assert.equal(encodePath("my docs/a b#c.md"), "my%20docs/a%20b%23c.md");
  assert.equal(rawUrl("ws_1", "src/ü ber/x y.html"), "/api/workspaces/ws_1/raw/src/%C3%BC%20ber/x%20y.html");
});

test("resolveRelative resolves links and images against the document's folder", () => {
  assert.equal(resolveRelative("docs/guide/intro.md", "img/a.png"), "docs/guide/img/a.png");
  assert.equal(resolveRelative("docs/guide/intro.md", "../api.md"), "docs/api.md");
  assert.equal(resolveRelative("docs/guide/intro.md", "./next.md#top"), "docs/guide/next.md");
  assert.equal(resolveRelative("docs/guide/intro.md", "/README.md"), "README.md");
  assert.equal(resolveRelative("README.md", "docs/x.md?v=2"), "docs/x.md");
  assert.equal(resolveRelative("a/b.md", "#section"), "a/b.md");
  assert.equal(resolveRelative("a/b.md", "../../../etc/passwd"), "etc/passwd", "never climbs above the folder root (the server also refuses it)");
});
