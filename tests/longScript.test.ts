import test from "node:test";
import assert from "node:assert/strict";
import { planSections, generateLongScript, countWords, type WriteSectionInfo } from "../server/longScript.ts";

const para = (tag: string, words: number) => Array.from({ length: words }, (_, i) => `${tag}w${i}`).join(" ");

test("planSections: sum equals target, intro first, outro last, parts near 900 words", () => {
  for (const target of [1801, 2500, 5000, 8000, 20000]) {
    const plans = planSections(target);
    assert.equal(plans.reduce((a, p) => a + p.words, 0), target);
    assert.equal(plans[0].role, "intro");
    assert.equal(plans[plans.length - 1].role, "outro");
    assert.ok(plans.every((p) => p.words <= 1000), `parts of ${target}: ${plans.map((p) => p.words)}`);
    assert.ok(plans.slice(1, -1).every((p) => p.role === "body"));
  }
  assert.equal(planSections(10).length, 2);
});

test("good model: every part is written once, in order, with outline, source slice and previous tail", async () => {
  const seen: WriteSectionInfo[] = [];
  const target = 4000;
  const r = await generateLongScript({
    targetWords: target,
    rawScript: Array.from({ length: 40 }, (_, i) => `Source sentence number ${i}.`).join(" "),
    makeOutline: async (plans) => plans.map((p) => `Topic ${p.index + 1}`),
    writeSection: async (info) => {
      seen.push(info);
      return para(`s${info.index}`, info.words);
    },
  });
  assert.equal(r.retries, 0);
  assert.equal(r.sections.length, planSections(target).length);
  assert.ok(Math.abs(r.words - target) <= 5);
  assert.deepEqual(seen[0].outline, planSections(target).map((_, i) => `Topic ${i + 1}`));
  assert.equal(seen[0].previousTail, "");
  assert.ok(seen[1].previousTail.endsWith("w" + (seen[0].words - 1)), "second part sees the end of the first");
  assert.ok(seen.every((s) => s.sourceSlice.length > 0));
});

test("model that stops early (too short) gets one retry; the better text is kept", async () => {
  let calls = 0;
  const r = await generateLongScript({
    targetWords: 3600,
    rawScript: "x y z",
    writeSection: async (info) => {
      calls++;
      if (info.index === 1 && !info.retryReason) return para("short", 100);
      return para(`s${info.index}${info.retryReason ?? ""}`, info.words);
    },
  });
  assert.equal(r.retries, 1);
  assert.equal(calls, planSections(3600).length + 1);
  assert.ok(r.sections[1].startsWith("s1too-short"));
});

test("model that repeats the previous part is detected and retried", async () => {
  const r = await generateLongScript({
    targetWords: 2700,
    rawScript: "",
    writeSection: async (info) => (info.index === 1 && !info.retryReason ? para("s0", info.words) : para(`s${info.index}${info.retryReason ?? ""}`, info.words)),
  });
  assert.equal(r.retries, 1);
  assert.ok(!r.sections[1].startsWith("s0w"), "repeated part was replaced");
});

test("a recap paragraph at the start of a part is dropped", async () => {
  const recap = para("end", 30);
  const r = await generateLongScript({
    targetWords: 1500, // two parts: the second one starts with a recap of the first
    rawScript: "",
    writeSection: async (info) => (info.index === 0 ? `${para("a", info.words - 30)}\n\n${recap}` : `${recap}\n\n${para("b", info.words)}`),
  });
  assert.equal((r.text.match(/endw0/g) || []).length, 1, "recap appears once");
});

test("outline failure falls back to generic part titles; a failing first part throws", async () => {
  let outline: string[] = [];
  await generateLongScript({
    targetWords: 1900, rawScript: "",
    makeOutline: async () => { throw new Error("boom"); },
    writeSection: async (info) => { outline = info.outline; return para("a", info.words); },
  });
  assert.deepEqual(outline, ["Part 1 of 3", "Part 2 of 3", "Part 3 of 3"].slice(0, outline.length));
  await assert.rejects(generateLongScript({ targetWords: 1900, rawScript: "", writeSection: async () => { throw new Error("API key invalid"); } }), /API key invalid/);
});

test("abort stops after the current part", async () => {
  const ac = new AbortController();
  let calls = 0;
  const r = await generateLongScript({
    targetWords: 5000, rawScript: "", signal: ac.signal,
    writeSection: async (info) => { calls++; if (calls === 2) ac.abort(); return para(`s${info.index}`, info.words); },
  });
  assert.equal(calls, 2);
  assert.ok(r.sections.length <= 2);
  assert.equal(countWords(r.text) > 0, true);
});
