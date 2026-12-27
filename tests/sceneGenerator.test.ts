import test from "node:test";
import assert from "node:assert/strict";
import { generateScenes, isNearDuplicate } from "../server/sceneGenerator.ts";

const sceneText = (i: number) => `Scene ${i + 1}: a unique shot number ${i + 1} with its own subject ${["fox", "owl", "bear", "wolf", "hare"][i % 5]}${i}`;

test("perfect model: every scene present, in order, with progress events", async () => {
  const events: number[] = [];
  const r = await generateScenes({
    count: 23,
    batchSize: 4,
    writeBatch: async (idx) => idx.map(sceneText),
    onScene: (s, done) => events.push(done),
  });
  assert.equal(r.scenes.length, 23);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.scenes.map((s) => s.id), Array.from({ length: 23 }, (_, i) => i + 1));
  assert.ok(r.scenes.every((s, i) => s.text === sceneText(i)));
  assert.equal(events[events.length - 1], 23);
});

test("model that skips scenes (returns fewer than asked): missing ones are retried one by one", async () => {
  let calls = 0;
  const r = await generateScenes({
    count: 10,
    batchSize: 5,
    writeBatch: async (idx) => {
      calls++;
      return idx.length > 1 ? idx.slice(0, 2).map(sceneText) : idx.map(sceneText); // multi-scene batches are truncated
    },
  });
  assert.deepEqual(r.failed, []);
  assert.equal(r.scenes.filter((s) => s.text).length, 10);
  assert.ok(calls > 2, "retries happened");
  assert.ok(r.scenes.every((s, i) => s.text === sceneText(i)), "retried scene is the right one");
});

test("model that loops (repeats the previous scene) is detected and retried", async () => {
  let attempt = 0;
  const r = await generateScenes({
    count: 4,
    batchSize: 4,
    writeBatch: async (idx) => {
      attempt++;
      if (idx.length === 4) return ["Scene one text here", "Scene one text here", "Scene one text here.", sceneText(3)];
      return idx.map(sceneText);
    },
  });
  assert.deepEqual(r.failed, []);
  assert.notEqual(r.scenes[1].text, r.scenes[0].text);
  assert.ok(attempt >= 3);
});

test("scene that never works is reported as failed, others still complete", async () => {
  const r = await generateScenes({
    count: 6,
    batchSize: 3,
    retriesPerScene: 2,
    writeBatch: async (idx) => idx.map((i) => (i === 4 ? "" : sceneText(i))), // scene 5 can never be written
  });
  assert.deepEqual(r.failed, [5]);
  assert.equal(r.scenes[4].failed, true);
  assert.equal(r.scenes.filter((s) => s.text).length, 5);
});

test("error on the very first batch is thrown (bad key / model offline) instead of hiding behind placeholders", async () => {
  await assert.rejects(
    generateScenes({ count: 5, batchSize: 2, writeBatch: async () => { throw new Error("API key invalid"); } }),
    /API key invalid/
  );
});

test("error in a later batch does not stop the storyboard", async () => {
  let n = 0;
  const r = await generateScenes({
    count: 6,
    batchSize: 2,
    writeBatch: async (idx) => {
      n++;
      if (idx[0] === 2 && idx.length === 2) throw new Error("temporary 503");
      return idx.map(sceneText);
    },
  });
  assert.deepEqual(r.failed, []);
  assert.equal(r.scenes.filter((s) => s.text).length, 6);
  assert.ok(r.firstError instanceof Error);
});

test("style guide is made once, passed to every batch and its failure is harmless", async () => {
  const seen: string[] = [];
  let made = 0;
  await generateScenes({
    count: 4, batchSize: 2,
    makeStyleGuide: async () => { made++; return "  Hero: a girl in a red coat  "; },
    writeBatch: async (idx, ctx) => { seen.push(ctx.styleGuide); return idx.map(sceneText); },
  });
  assert.equal(made, 1);
  assert.deepEqual(seen, ["Hero: a girl in a red coat", "Hero: a girl in a red coat"]);

  const r = await generateScenes({
    count: 2, batchSize: 2,
    makeStyleGuide: async () => { throw new Error("nope"); },
    writeBatch: async (idx, ctx) => { assert.equal(ctx.styleGuide, ""); return idx.map(sceneText); },
  });
  assert.deepEqual(r.failed, []);
});

test("abort stops further calls", async () => {
  const ac = new AbortController();
  let calls = 0;
  const r = await generateScenes({
    count: 20, batchSize: 2, signal: ac.signal,
    writeBatch: async (idx) => { calls++; if (calls === 2) ac.abort(); return idx.map(sceneText); },
  });
  assert.equal(calls, 2);
  assert.ok(r.scenes.filter((s) => s.text).length <= 4);
});

test("isNearDuplicate", () => {
  assert.ok(isNearDuplicate("A fox runs.", "a fox runs"));
  assert.ok(!isNearDuplicate("A fox runs through snow", "An owl sleeps on a branch"));
});
