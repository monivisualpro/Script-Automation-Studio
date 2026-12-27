import test from "node:test";
import assert from "node:assert/strict";
import { parseDurationToSeconds, formatClock, buildTimestampAnchors, timestampDirective } from "../server/timestamps.ts";

test("parseDurationToSeconds", () => {
  assert.equal(parseDurationToSeconds("10:00"), 600);
  assert.equal(parseDurationToSeconds("1:05:30"), 3930);
  assert.equal(parseDurationToSeconds("90s"), 90);
  assert.equal(parseDurationToSeconds("12 min"), 720);
  assert.equal(parseDurationToSeconds("7"), 420);
  assert.equal(parseDurationToSeconds("abc"), 0);
  assert.equal(parseDurationToSeconds(""), 0);
});

test("formatClock", () => {
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(65), "1:05");
  assert.equal(formatClock(3930), "1:05:30");
});

test("anchors start at 0:00, increase and stay inside the video", () => {
  const text = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} says something.`).join(" ");
  const a = buildTimestampAnchors(text, "10:00", 8);
  assert.equal(a.length, 8);
  assert.equal(a[0].time, "0:00");
  const secs = a.map((x) => parseDurationToSeconds(x.time));
  assert.deepEqual([...secs].sort((x, y) => x - y), secs);
  assert.ok(secs[secs.length - 1] < 600);
  assert.equal(timestampDirective("x", "nonsense"), "");
});
