import test from "node:test";
import assert from "node:assert/strict";
import { loadMemory, memoryInstruction, MEMORY_MAX } from "../src/lib/memory.ts";

test("memory is capped, and empty notes add nothing to the instructions", () => {
  assert.equal(loadMemory({ getItem: () => null }), "");
  assert.equal(loadMemory({ getItem: () => "x".repeat(MEMORY_MAX + 9) }).length, MEMORY_MAX);
  assert.equal(memoryInstruction("   "), "");
  assert.match(memoryInstruction("Reply in Urdu"), /Reply in Urdu$/);
});
