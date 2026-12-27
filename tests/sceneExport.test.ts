import test from "node:test";
import assert from "node:assert/strict";
import { formatSrtTime, formatClock, scenesToCsv, scenesToJson, scenesToSrt } from "../src/lib/sceneExport.ts";

const scenes = [
  { id: 1, text: 'Wide shot, "golden" hour\nLine 2' },
  { id: 2, text: "" },
  { id: 3, text: "Closeup, rain" },
];

test("time formats", () => {
  assert.equal(formatSrtTime(0), "00:00:00,000");
  assert.equal(formatSrtTime(83.5), "00:01:23,500");
  assert.equal(formatSrtTime(3725.04), "01:02:05,040");
  assert.equal(formatClock(83), "1:23");
  assert.equal(formatClock(3725), "1:02:05");
});

test("CSV: header, BOM, quoting of commas/quotes/newlines, failed scene skipped but timing kept", () => {
  const csv = scenesToCsv(scenes, 8);
  assert.ok(csv.startsWith("\uFEFFscene,start,end,prompt\r\n"));
  assert.ok(csv.includes('1,0:00,0:08,"Wide shot, ""golden"" hour\nLine 2"'));
  assert.ok(csv.includes("3,0:16,0:24,\"Closeup, rain\""));
  assert.ok(!csv.includes("\r\n2,"));
});

test("JSON: parses back, keeps real scene numbers and seconds", () => {
  const parsed = JSON.parse(scenesToJson(scenes, 5));
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[1], { scene: 3, start: "0:10", end: "0:15", startSeconds: 10, endSeconds: 15, prompt: "Closeup, rain" });
});

test("SRT: numbered cues, no blank lines inside a cue, consecutive times", () => {
  const srt = scenesToSrt(scenes, 8);
  assert.equal(
    srt,
    "1\n00:00:00,000 --> 00:00:08,000\nScene 1: Wide shot, \"golden\" hour\nLine 2\n\n2\n00:00:16,000 --> 00:00:24,000\nScene 3: Closeup, rain\n"
  );
  assert.equal(scenesToSrt([], 8), "");
});

test("Urdu text survives CSV and JSON", () => {
  const ur = [{ id: 1, text: "یہ ایک منظر ہے" }];
  assert.ok(scenesToCsv(ur, 6).includes("یہ ایک منظر ہے"));
  assert.equal(JSON.parse(scenesToJson(ur, 6))[0].prompt, "یہ ایک منظر ہے");
});
