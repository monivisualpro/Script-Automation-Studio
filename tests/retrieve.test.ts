import test from "node:test";
import assert from "node:assert/strict";
import { relevantParts } from "../src/lib/retrieve.ts";

test("long documents are cut to the parts about the question, otherwise left whole", () => {
  const filler = "lorem ipsum dolor ".repeat(3000);
  const doc = `${filler}\nThe zebra budget is forty.\n${filler}\nاردو میں کتاب\n${filler}`;
  const found = relevantParts(doc, "What is the zebra budget?");
  assert.ok(found.includes("forty") && found.length < 14000);
  assert.ok(relevantParts(doc, "کتاب").includes("اردو"));
  assert.equal(relevantParts(doc, "qqqq"), doc);
  assert.equal(relevantParts("short", "short"), "short");
});
