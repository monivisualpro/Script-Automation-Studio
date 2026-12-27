import test from "node:test";
import assert from "node:assert/strict";
import { nextWordEnd, commonPrefixLength, wordsPerTick } from "../src/lib/typewriter.ts";

test("nextWordEnd moves word by word", () => {
  const t = "Hello brave new world";
  // the space after a word is revealed together with it, so the next word never "jumps" onto the previous one
  assert.equal(t.slice(0, nextWordEnd(t, 0, 1)), "Hello ");
  assert.equal(t.slice(0, nextWordEnd(t, 6, 1)), "Hello brave ");
  assert.equal(t.slice(0, nextWordEnd(t, 0, 3)), "Hello brave new ");
  assert.equal(nextWordEnd(t, t.length, 1), t.length);
  assert.equal(nextWordEnd(t, 0, 99), t.length);
});

test("nextWordEnd keeps a line break together with the previous word and handles Urdu", () => {
  const t = "Line one\nLine two";
  assert.equal(t.slice(0, nextWordEnd(t, 0, 2)), "Line one\n");
  const u = "یہ ایک مثال ہے";
  assert.equal(u.slice(0, nextWordEnd(u, 0, 2)), "یہ ایک ");
});

test("commonPrefixLength", () => {
  assert.equal(commonPrefixLength("abcdef", "abcxyz"), 3);
  assert.equal(commonPrefixLength("abc", "abc"), 3);
  assert.equal(commonPrefixLength("", "abc"), 0);
});

test("wordsPerTick speeds up with a big backlog but never exceeds 60", () => {
  assert.equal(wordsPerTick(10), 1);
  assert.ok(wordsPerTick(20000) > 1);
  assert.ok(wordsPerTick(10_000_000) <= 60);
});
