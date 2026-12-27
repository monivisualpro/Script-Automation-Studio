import test from "node:test";
import assert from "node:assert/strict";
import { splitIntoBeats, clampSceneCount, pickBatchSize, chunkRanges, normalizeSceneText, pickBatchScenes } from "../server/sceneBatching.ts";

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

test("splitIntoBeats always returns exactly N pieces and keeps every word in order", () => {
  for (const [wc, n] of [[300, 75], [100, 30], [40, 40], [1200, 150], [20, 7], [1000, 500]] as const) {
    const text = words(wc);
    const beats = splitIntoBeats(text, n);
    assert.equal(beats.length, n, `${wc} words -> ${n} beats`);
    assert.equal(beats.join(" ").trim().replace(/\s+/g, " "), text, "no word lost or reordered");
  }
});

test("splitIntoBeats respects sentence boundaries for normal prose and Urdu punctuation", () => {
  const text = "One two three. Four five six. Seven eight nine. Ten eleven twelve۔ Thirteen fourteen fifteen।";
  const beats = splitIntoBeats(text, 5);
  assert.equal(beats.length, 5);
  assert.ok(beats.every((b) => b.length > 0));
});

test("splitIntoBeats with an empty transcript returns N empty beats", () => {
  assert.deepEqual(splitIntoBeats("  ", 3), ["", "", ""]);
});

test("clampSceneCount", () => {
  assert.equal(clampSceneCount("75"), 75);
  assert.equal(clampSceneCount(9999), 500);
  assert.equal(clampSceneCount(0), 10);
  assert.equal(clampSceneCount("abc"), 10);
});

test("pickBatchSize and chunkRanges", () => {
  assert.ok(pickBatchSize(15, true) <= 4 && pickBatchSize(15, true) >= 1);
  assert.ok(pickBatchSize(15, false) >= 2 && pickBatchSize(15, false) <= 8);
  assert.deepEqual(chunkRanges(7, 3), [[0, 3], [3, 6], [6, 7]]);
  assert.deepEqual(chunkRanges(0, 3), []);
});

test("normalizeSceneText strips scene/line labels", () => {
  assert.equal(normalizeSceneText("Scene 4: A man walks\nLine 2 - wide shot\n\n- Line 3: warm light"), "A man walks\nwide shot\nwarm light");
});

test("pickBatchScenes returns texts in order and ignores model ids", () => {
  const out = pickBatchScenes({ scenes: [{ id: 9, text: "a" }, { id: 9, text: "b" }, { id: 1, text: "" }, { id: 2, text: "c" }] }, 2);
  assert.deepEqual(out, ["a", "b"]);
  assert.deepEqual(pickBatchScenes(null, 3), []);
});

test("pickBatchScenes places texts by id so a skipped scene does not shift the others", () => {
  const parsed = { scenes: [{ id: 5, text: "five" }, { id: 7, text: "seven" }] };
  assert.deepEqual(pickBatchScenes(parsed, [5, 6, 7]), ["five", "", "seven"]);
});

test("pickBatchScenes falls back to order when ids are missing or wrong, and pads missing slots", () => {
  assert.deepEqual(pickBatchScenes({ scenes: [{ text: "a" }, { text: "b" }] }, [3, 4, 5]), ["a", "b", ""]);
  assert.deepEqual(pickBatchScenes({ scenes: [{ id: 1, text: "a" }, { id: 1, text: "b" }] }, [8, 9]), ["a", "b"]);
});
