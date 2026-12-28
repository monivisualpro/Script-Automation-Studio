import test from "node:test";
import assert from "node:assert/strict";
import { branchBefore } from "../src/lib/branch.ts";

test("edit & resend makes a branch and never touches the original chat", () => {
  const original = { id: "a", title: "Plan", updatedAt: 1, projectId: "p", messages: [{ id: "1" }, { id: "2" }, { id: "3" }] };
  const copy = branchBefore(original, "3", "b", 9)!;
  assert.deepEqual([copy.id, copy.title, copy.projectId, copy.messages.map((m) => m.id)], ["b", "Plan (edited)", "p", ["1", "2"]]);
  assert.equal(original.messages.length, 3);
  assert.equal(branchBefore(copy, "1", "c", 10)!.title, "Plan (edited)");
  assert.equal(branchBefore(original, "nope", "d", 1), null);
});
