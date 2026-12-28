import test from "node:test";
import assert from "node:assert/strict";
import { parsePrompts, roughTokens } from "../src/lib/prompts.ts";

test("saved prompts survive damaged storage; token count is an estimate", () => {
  for (const bad of [null, "{", '{"a":1}', "[null,1]"]) assert.deepEqual(parsePrompts(bad), []);
  assert.equal(parsePrompts(JSON.stringify([{ id: "1", title: "t".repeat(200), text: "x" }]))[0].title.length, 80);
  assert.equal(roughTokens(["abcd", "abcde"]), 3);
});
