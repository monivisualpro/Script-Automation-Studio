import test from "node:test";
import assert from "node:assert/strict";
import { makeHistoryTitle, formatHistoryDate } from "../src/lib/historyClient.ts";

test("titles: script uses the first line of the result; falls back to the input; storyboard counts real scenes", () => {
  assert.equal(makeHistoryTitle("script", { polishedScript: "\n\n  Hello world, this is the opening.\nSecond line", rawScript: "raw" }), "Hello world, this is the opening.");
  assert.equal(makeHistoryTitle("script", { polishedScript: "", rawScript: "Only the raw notes" }), "Only the raw notes");
  assert.equal(makeHistoryTitle("script", {}), "Script");
  assert.equal(makeHistoryTitle("storyboard", { transcript: "A fox in winter", scenes: [{ text: "a" }, { text: "" }, { text: "c" }] }), "2 scenes - A fox in winter");
  assert.ok(makeHistoryTitle("script", { polishedScript: "x".repeat(200) }).length <= 70);
});

test("formatHistoryDate: today shows only the time", () => {
  const now = new Date(2026, 11, 10, 15, 30).getTime();
  assert.match(formatHistoryDate(new Date(2026, 11, 10, 9, 5).getTime(), now), /^Today /);
  assert.doesNotMatch(formatHistoryDate(new Date(2026, 11, 1, 9, 5).getTime(), now), /^Today /);
});
