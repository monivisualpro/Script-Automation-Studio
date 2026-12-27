import test from "node:test";
import assert from "node:assert/strict";
import { parseBasicAuth, passwordsMatch, createAccessGuard } from "../server/accessGuard.ts";

const basic = (user: string, pass: string) => "Basic " + Buffer.from(`${user}:${pass}`).toString("base64");
function run(guard: ReturnType<typeof createAccessGuard>, authorization?: string) {
  const out = { nexted: false, status: 0, headers: {} as Record<string, string>, body: "" };
  const res: any = { status(c: number) { out.status = c; return res; }, setHeader(k: string, v: string) { out.headers[k] = v; }, end(b?: string) { out.body = b || ""; } };
  guard({ headers: authorization ? { authorization } : {} }, res, () => { out.nexted = true; });
  return out;
}

test("parseBasicAuth", () => {
  assert.deepEqual(parseBasicAuth(basic("me", "p:a:ss")), { user: "me", password: "p:a:ss" });
  assert.equal(parseBasicAuth("Bearer abc"), null);
  assert.equal(parseBasicAuth(undefined), null);
  assert.equal(parseBasicAuth("Basic !!!"), null);
  assert.equal(parseBasicAuth("Basic " + Buffer.from("nocolon").toString("base64")), null);
});

test("passwordsMatch", () => {
  assert.ok(passwordsMatch("secret", "secret"));
  assert.ok(!passwordsMatch("secret", "Secret"));
  assert.ok(!passwordsMatch("", "secret"));
});

test("guard: no password or not enforced -> open (normal local use is unchanged)", () => {
  assert.equal(run(createAccessGuard(undefined, true)).nexted, true);
  assert.equal(run(createAccessGuard("  ", true)).nexted, true);
  assert.equal(run(createAccessGuard("secret", false)).nexted, true);
});

test("guard: password + network exposure -> 401 with a login prompt unless the right password is sent", () => {
  const guard = createAccessGuard("s3cret", true);
  const none = run(guard);
  assert.equal(none.nexted, false);
  assert.equal(none.status, 401);
  assert.match(none.headers["WWW-Authenticate"], /^Basic realm=/);
  assert.equal(run(guard, basic("x", "wrong")).status, 401);
  assert.equal(run(guard, "Bearer s3cret").status, 401);
  assert.equal(run(guard, basic("anyone", "s3cret")).nexted, true);
});
