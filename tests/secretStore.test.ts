import test from "node:test";
import assert from "node:assert/strict";
import {
  isProtectedValue, protectValue, unprotectValue, unprotectEnv, detectBackend, createDpapiBackend, createElectronBackend, summarizeEnvFile,
  type RunCommand, type SecretBackend,
} from "../server/secretStore.ts";

/** A fake "PowerShell": encrypt = reverse + hex, decrypt = the opposite. Records what it was asked to run. */
function fakePowerShell() {
  const calls: Array<{ file: string; args: string[]; stdin: string }> = [];
  const run: RunCommand = async (file, args, stdin) => {
    calls.push({ file, args, stdin });
    const script = args[args.length - 1];
    if (script.includes("ConvertFrom-SecureString")) {
      const hex = Buffer.from([...stdin].reverse().join("")).toString("hex").padEnd(48, "0");
      return { code: 0, stdout: "\uFEFF" + hex + "\r\n", stderr: "" };
    }
    const clean = stdin.trim().replace(/0+$/, "");
    return { code: 0, stdout: [...Buffer.from(clean, "hex").toString()].reverse().join(""), stderr: "" };
  };
  return { run, calls };
}

test("DPAPI backend: secret goes through stdin (never the command line), BOM/newlines are handled, round-trip works", async () => {
  const ps = fakePowerShell();
  const b = createDpapiBackend(ps.run);
  const r = await protectValue("AIzaSy-secret-KEY", b);
  assert.equal(r.protected, true);
  assert.match(r.stored, /^enc:v1:dpapi:[0-9a-f]{40,}$/);
  assert.ok(!r.stored.includes("secret"));
  for (const c of ps.calls) {
    assert.equal(c.file, "powershell.exe");
    assert.ok(!c.args.join(" ").includes("AIzaSy"), "plain key must not be on the command line");
  }
  assert.equal(await unprotectValue(r.stored, b), "AIzaSy-secret-KEY");
});

test("protectValue never breaks saving: backend errors / mismatching round trip / no backend -> plain value + reason", async () => {
  const failing: SecretBackend = { id: "dpapi", label: "x", encrypt: async () => { throw new Error("boom"); }, decrypt: async () => "" };
  const r1 = await protectValue("key123", failing);
  assert.deepEqual([r1.stored, r1.protected], ["key123", false]);
  assert.match(r1.reason!, /plain text/);
  const lying: SecretBackend = { id: "dpapi", label: "x", encrypt: async () => "abcd".repeat(12), decrypt: async () => "something else" };
  assert.equal((await protectValue("key123", lying)).protected, false);
  const none = await protectValue("key123", null);
  assert.equal(none.protected, false);
  assert.match(none.reason!, /no key protection/);
  assert.deepEqual(await protectValue("", failing), { stored: "", protected: false });
});

test("PowerShell errors are turned into clear failures", async () => {
  const bad: RunCommand = async () => ({ code: 1, stdout: "", stderr: "denied" });
  await assert.rejects(createDpapiBackend(bad).encrypt("x"), /could not encrypt/);
  await assert.rejects(createDpapiBackend(bad).decrypt("ab".repeat(30)), /could not decrypt/);
  await assert.rejects(createDpapiBackend(bad).decrypt("not hex; rm -rf"), /invalid format/);
});

test("backend choice: Electron keychain first, Windows DPAPI next, otherwise none; can be switched off", () => {
  const ss = { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() };
  assert.equal(detectBackend({ electronSafeStorage: ss, platform: "linux" })!.id, "electron");
  assert.equal(detectBackend({ platform: "win32" })!.id, "dpapi");
  assert.equal(detectBackend({ platform: "linux" }), null);
  assert.equal(detectBackend({ platform: "darwin" }), null);
  assert.equal(detectBackend({ platform: "win32", disabled: true }), null);
  assert.equal(detectBackend({ platform: "win32", electronSafeStorage: { ...ss, isEncryptionAvailable: () => false } })!.id, "dpapi");
});

test("Electron backend round trip", async () => {
  const ss = { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from("E:" + s), decryptString: (b: Buffer) => b.toString().slice(2) };
  const b = createElectronBackend(ss);
  const r = await protectValue("sk-abc", b);
  assert.match(r.stored, /^enc:v1:electron:/);
  assert.equal(await unprotectValue(r.stored, b), "sk-abc");
});

test("unprotectValue: plain passes through; wrong backend or missing backend throws a clear error", async () => {
  assert.equal(await unprotectValue("plain-key", null), "plain-key");
  await assert.rejects(unprotectValue("enc:v1:dpapi:" + "ab".repeat(30), null), /not available here/);
  const el = createElectronBackend({ isEncryptionAvailable: () => true, encryptString: Buffer.from, decryptString: (b: Buffer) => b.toString() } as any);
  await assert.rejects(unprotectValue("enc:v1:dpapi:" + "ab".repeat(30), el), /not available here/);
});

test("unprotectEnv decrypts what it can and removes what it cannot (no ciphertext ever used as a key)", async () => {
  const ps = fakePowerShell();
  const b = createDpapiBackend(ps.run);
  const env: Record<string, string | undefined> = {
    GEMINI_API_KEY: (await protectValue("gem-key", b)).stored,
    OPENAI_API_KEY: "plain-openai",
    ANTHROPIC_API_KEY: "enc:v1:electron:AAAA",
    AI_PROVIDER: "gemini",
  };
  const r = await unprotectEnv(env, b);
  assert.deepEqual(r.decrypted, ["GEMINI_API_KEY"]);
  assert.equal(env.GEMINI_API_KEY, "gem-key");
  assert.equal(env.OPENAI_API_KEY, "plain-openai");
  assert.equal("ANTHROPIC_API_KEY" in env, false);
  assert.equal(r.failed.length, 1);
  assert.equal(r.failed[0].key, "ANTHROPIC_API_KEY");
});

test("summarizeEnvFile lists protected and plain secrets and ignores everything else", () => {
  const s = summarizeEnvFile("# comment\r\nPORT=3000\r\nGEMINI_API_KEY=enc:v1:dpapi:abcd\r\nOPENAI_API_KEY=sk-123\r\nANTHROPIC_API_KEY=\r\nAI_PROVIDER=gemini\r\n");
  assert.deepEqual(s, { protectedKeys: ["GEMINI_API_KEY"], plainKeys: ["OPENAI_API_KEY"] });
  assert.equal(isProtectedValue("enc:v1:x"), true);
  assert.equal(isProtectedValue("sk-123"), false);
});
