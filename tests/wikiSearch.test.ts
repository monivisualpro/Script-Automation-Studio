import test from "node:test";
import assert from "node:assert/strict";
import { searchWikipedia } from "../src/lib/wikiSearch.ts";

test("Wikipedia search: fixed host, ordered results with sources, clear failures", async () => {
  let asked = "";
  const fake = (body: unknown) => (async (url: string) => ((asked = url), new Response(JSON.stringify(body)))) as any;
  const pages = { query: { pages: { 2: { index: 2, title: "B", extract: "bee" }, 1: { index: 1, title: "A page", extract: "x".repeat(3000) } } } };
  const r = await searchWikipedia("https://evil.example/?a=1&b", fake(pages));
  assert.equal(new URL(asked).hostname, "en.wikipedia.org");
  assert.ok(r.content.indexOf("A page") < r.content.indexOf("\nB\n"));
  assert.ok(r.content.includes("https://en.wikipedia.org/wiki/A_page") && r.content.length < 2000);
  await searchWikipedia("پاکستان", fake(pages));
  assert.equal(new URL(asked).hostname, "ur.wikipedia.org");
  await assert.rejects(searchWikipedia("  ", fake(pages)));
  await assert.rejects(searchWikipedia("q", fake({})), /nothing/);
});
