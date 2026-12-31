import test from "node:test";
import assert from "node:assert/strict";
import { googleSafeUrl } from "../src/lib/chatTools.ts";

test("Google search always asks for SafeSearch and cannot be turned into another address", () => {
  const u = new URL(googleSafeUrl("a&safe=off #x"));
  assert.deepEqual([u.origin, u.pathname, u.searchParams.getAll("safe"), u.searchParams.get("q")], ["https://www.google.com", "/search", ["active"], "a&safe=off #x"]);
});
