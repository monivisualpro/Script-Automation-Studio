import test from "node:test";
import assert from "node:assert/strict";
import { parseInline, parseMarkdown, safeUrl, type Block, type Inline } from "../src/lib/markdown.ts";

const plain = (nodes: Inline[]): string =>
  nodes.map((n) => (n.t === "text" || n.t === "code" ? n.v : n.t === "softbreak" ? "\n" : n.t === "br" ? "<br>" : n.t === "image" ? `[img:${n.alt}]` : plain(n.c))).join("");

test("safeUrl blocks script schemes (even obfuscated) and allows normal links/images", () => {
  for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", " java\tscript:alert(1)", "vbscript:x", "data:text/html;base64,PHNjcmlwdD4=", "file:///etc/passwd", "//evil.com/x", "\u0001javascript:1"]) {
    assert.equal(safeUrl(bad, "link"), null, bad);
    assert.equal(safeUrl(bad, "image"), null, bad);
  }
  assert.equal(safeUrl("https://a.com/x", "link"), "https://a.com/x");
  assert.equal(safeUrl("mailto:a@b.co", "link"), "mailto:a@b.co");
  assert.equal(safeUrl("docs/readme.md#top", "link"), "docs/readme.md#top");
  assert.equal(safeUrl("img/a.png", "image"), "img/a.png");
  assert.equal(safeUrl("mailto:a@b.co", "image"), null);
  assert.ok(safeUrl("data:image/png;base64,iVBORw0KGgo=", "image"));
  assert.equal(safeUrl("data:image/svg+xml;base64,PHN2Zz4=", "image"), null, "svg data URLs can carry scripts");
});

test("inline: emphasis, code, strike, escapes", () => {
  const n = parseInline("a **bold** and *it* and ~~gone~~ and `code` and \\*lit\\*");
  assert.deepEqual(n.map((x) => x.t), ["text", "strong", "text", "em", "text", "del", "text", "code", "text"]);
  assert.equal(plain(n), "a bold and it and gone and code and *lit*");
  const nested = parseInline("**bold with *em* inside**");
  assert.equal(nested[0].t, "strong");
  assert.equal(plain(nested), "bold with em inside");
  assert.deepEqual(parseInline("``a ` b``"), [{ t: "code", v: "a ` b" }]);
});

test("inline: snake_case, math and lone asterisks are NOT emphasis", () => {
  for (const s of ["use my_var_name here", "2 * 3 * 4 = 24", "file_name.test_case.ts", "a * b", "**", "5 _ 6", "price*qty"]) {
    assert.ok(parseInline(s).every((x) => x.t === "text"), s);
  }
  assert.equal(plain(parseInline("snake_case and _real em_")), "snake_case and real em");
  assert.equal(parseInline("snake_case and _real em_").some((x) => x.t === "em"), true);
});

test("inline: links, images, autolinks and dangerous URLs", () => {
  const l = parseInline("see [the docs](https://a.com/x_(y) \"title\") now");
  assert.deepEqual(l[1], { t: "link", href: "https://a.com/x_(y)", c: [{ t: "text", v: "the docs" }] });
  assert.equal(plain(parseInline("[click](javascript:alert(1))")), "click");
  assert.ok(!parseInline("[click](javascript:alert(1))").some((x) => x.t === "link"));
  assert.deepEqual(parseInline("![logo](img/logo.png)")[0], { t: "image", src: "img/logo.png", alt: "logo" });
  assert.equal(parseInline("![x](javascript:alert(1))")[0].t, "text");
  const bare = parseInline("visit https://example.com/path, then (https://b.org/a_(b)).");
  const links = bare.filter((x): x is Extract<Inline, { t: "link" }> => x.t === "link");
  assert.equal(links[0].href, "https://example.com/path");
  assert.equal(links[1].href, "https://b.org/a_(b)");
  assert.equal(parseInline("<https://a.com>")[0].t, "link");
  assert.equal(parseInline("a [b] c (d)").every((x) => x.t === "text"), true);
});

test("inline: raw HTML stays text (rendered escaped by React), never an element", () => {
  const n = parseInline('<img src=x onerror="alert(1)"> <script>alert(1)</script>');
  assert.ok(n.every((x) => x.t === "text"));
  assert.match(plain(n), /<script>alert\(1\)<\/script>/);
});

test("inline: hard and soft line breaks", () => {
  assert.deepEqual(parseInline("a\nb").map((x) => x.t), ["text", "softbreak", "text"]);
  assert.deepEqual(parseInline("a  \nb").map((x) => x.t), ["text", "br", "text"]);
  assert.deepEqual(parseInline("a\\\nb").map((x) => x.t), ["text", "br", "text"]);
});

test("blocks: headings (ATX + setext) with ids, hr, paragraphs", () => {
  const b = parseMarkdown("# Title *here*\n\nSome text\nsecond line\n\nSub\n---\n\n***\n\n### Deep ###\n#hashtag");
  assert.deepEqual(b.map((x) => x.t), ["heading", "para", "heading", "hr", "heading", "para"]);
  const h = b[0] as Extract<Block, { t: "heading" }>;
  assert.equal(h.level, 1);
  assert.equal(h.id, "title-here");
  assert.equal((b[2] as any).level, 2);
  assert.equal((b[4] as any).level, 3);
  assert.equal(plain((b[5] as any).c), "#hashtag");
});

test("blocks: fenced code (with lang), tildes, unterminated fence while streaming", () => {
  const b = parseMarkdown("text\n\n```ts\nconst a = 1;\n\nconst b = '<b>';\n```\n\n~~~\nplain\n~~~\n\n```html\n<h1>unfinished");
  assert.deepEqual(b.map((x) => x.t), ["para", "code", "code", "code"]);
  assert.deepEqual(b[1], { t: "code", lang: "ts", v: "const a = 1;\n\nconst b = '<b>';" });
  assert.equal((b[2] as any).v, "plain");
  assert.deepEqual(b[3], { t: "code", lang: "html", v: "<h1>unfinished" });
  const nested = parseMarkdown("````md\n```js\nx\n```\n````");
  assert.equal((nested[0] as any).v, "```js\nx\n```");
});

test("blocks: lists (bullets, ordered start, tasks, nesting, loose items)", () => {
  const b = parseMarkdown("Intro:\n- one\n- two\n  - nested a\n  - nested b\n- three\n\n3. third\n4. fourth\n\n- [x] done\n- [ ] todo\n\n* a\n\n* b");
  assert.deepEqual(b.map((x) => x.t), ["para", "list", "list", "list", "list"]);
  const l1 = b[1] as Extract<Block, { t: "list" }>;
  assert.equal(l1.items.length, 3);
  const nested = l1.items[1].c.find((x) => x.t === "list") as Extract<Block, { t: "list" }>;
  assert.equal(nested.items.length, 2);
  const l2 = b[2] as Extract<Block, { t: "list" }>;
  assert.equal(l2.ordered, true);
  assert.equal(l2.start, 3);
  const l3 = b[3] as Extract<Block, { t: "list" }>;
  assert.deepEqual(l3.items.map((i) => i.checked), [true, false]);
  assert.equal((b[4] as Extract<Block, { t: "list" }>).items.length, 2, "blank line between items keeps one list");
});

test("blocks: nested content inside list items (paragraph + code)", () => {
  const b = parseMarkdown("1. Install\n\n   ```bash\n   npm i\n   ```\n\n2. Run");
  const l = b[0] as Extract<Block, { t: "list" }>;
  assert.equal(l.items.length, 2);
  assert.deepEqual(l.items[0].c.map((x) => x.t), ["para", "code"]);
  assert.equal((l.items[0].c[1] as any).v, "npm i");
});

test("blocks: blockquotes (nested) and tables with alignment and escaped pipes", () => {
  const b = parseMarkdown("> quote line\n> > inner\n\n| Name | Qty | Note |\n|:-----|:---:|-----:|\n| a | 1 | x \\| y |\n| b | 2 |");
  assert.equal(b[0].t, "quote");
  assert.equal((b[0] as any).c[1].t, "quote");
  const t = b[1] as Extract<Block, { t: "table" }>;
  assert.deepEqual(t.align, ["left", "center", "right"]);
  assert.equal(t.rows.length, 2);
  assert.equal(plain(t.rows[0][2]), "x | y");
  assert.equal(t.rows[1].length, 3, "short rows are padded");
});

test("front matter and CRLF/tabs are handled", () => {
  const b = parseMarkdown("---\ntitle: Hi\n---\r\n# Doc\r\n\r\ntext");
  assert.deepEqual(b.map((x) => x.t), ["code", "heading", "para"]);
  assert.equal((b[0] as any).lang, "yaml");
});

test("robust: empty input, weird input and big input never throw", () => {
  assert.deepEqual(parseMarkdown(""), []);
  for (const s of ["|", "||\n|-|", "- ", "1.", ">", "```", "[", "![", "[a](", "**", "<", "\\", "# ", "---\n", "a\n===\n===", "| a |\n| - |\n"]) {
    assert.doesNotThrow(() => parseMarkdown(s), JSON.stringify(s));
  }
  const big = Array.from({ length: 5000 }, (_, i) => `- item ${i} with **bold** and \`code\` and [l](https://x.com/${i})`).join("\n");
  const t0 = Date.now();
  const b = parseMarkdown(big);
  assert.equal((b[0] as any).items.length, 5000);
  assert.ok(Date.now() - t0 < 3000, "parsing 5000 list items must stay fast");
  const pathological = "*".repeat(3000) + "a" + "_".repeat(3000);
  const t1 = Date.now();
  parseInline(pathological);
  assert.ok(Date.now() - t1 < 2000, "no catastrophic backtracking on delimiter runs");
});
