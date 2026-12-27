import test from "node:test";
import assert from "node:assert/strict";
import { computeCalculatedShots, parseCalcInputs, scenesWhileTyping, MAX_SCENES } from "../src/lib/shotsCalc.ts";

test("10 minutes at 8 seconds per shot = 75 shots; rounds up; zero length = 0", () => {
  assert.equal(computeCalculatedShots(10, 0, 8).totalShots, 75);
  assert.equal(computeCalculatedShots(0, 10, 8).totalShots, 2);
  assert.equal(computeCalculatedShots(0, 1, 8).totalShots, 1);
  assert.equal(computeCalculatedShots(0, 0, 8).totalShots, 0);
});

test("invalid numbers are made safe", () => {
  const r = computeCalculatedShots(NaN, 99, 0);
  assert.deepEqual([r.safeMins, r.safeSecs, r.safeShot], [0, 59, 1]);
  assert.deepEqual(parseCalcInputs("", "75", "abc"), { mins: 0, secs: 59, shot: 1 });
  assert.deepEqual(parseCalcInputs("12", "30", "6"), { mins: 12, secs: 30, shot: 6 });
});

test("while typing: half-typed boxes never change the scene count; big values are capped at 500", () => {
  assert.equal(scenesWhileTyping("10", "0", ""), null);
  assert.equal(scenesWhileTyping("", "0", "8"), null);
  assert.equal(scenesWhileTyping("0", "0", "8"), null);
  assert.equal(scenesWhileTyping("10", "0", "8"), 75);
  assert.equal(scenesWhileTyping("240", "0", "1"), MAX_SCENES);
});
