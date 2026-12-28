import test from "node:test";
import assert from "node:assert/strict";
import { filterCommands } from "../src/lib/commands.ts";

test("command search matches every typed word in the label or keywords", () => {
  const list = [{ id: "a", label: "Open Settings", words: "updates", run() {} }, { id: "b", label: "Go to Studio", run() {} }];
  assert.deepEqual(filterCommands(list, "").map((c) => c.id), ["a", "b"]);
  assert.deepEqual(filterCommands(list, "UPD open").map((c) => c.id), ["a"]);
  assert.equal(filterCommands(list, "zzz").length, 0);
});
