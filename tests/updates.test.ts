import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const u = require("../electron/updates.cjs");
const { createUpdateService, registerUpdates, EVERY_MS } = require("../electron/updateService.cjs");

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "upd-"));

function manifest(version = "0.0.1", extra: Record<string, unknown> = {}, sha = SHA_A) {
  const base = `https://github.com/monivisualpro/Script-Automation-Studio/releases/download/v${version}`;
  const a = (name: string, arch: string) => ({ url: `${base}/${name}`, fileName: name, sizeBytes: 100, arch, sha256: sha, checksumStatus: "verified" });
  return {
    schemaVersion: 1,
    softwareId: u.SOFTWARE_ID,
    version,
    releaseDate: "2026-12-26T10:00:00Z",
    notes: ["<b>Fixed</b> things", "<script>alert(1)</script>Safe"],
    releasePage: `https://github.com/monivisualpro/Script-Automation-Studio/releases/tag/v${version}`,
    platforms: {
      windows: a("Setup.exe", "x64"),
      macos: { variants: { arm64: a("arm.dmg", "arm64"), x64: a("intel.dmg", "x64") } },
      linux: a("app.AppImage", "x64"),
    },
    ...extra,
  };
}

const response = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
/** primary / live are a manifest, or an Error for a failed connection */
const fake = (primary: unknown, live: unknown) => async (url: string) => {
  const v = url.includes("web.app") ? primary : live;
  if (v instanceof Error) throw v;
  return v instanceof Response ? v : response(v);
};
const check = (primary: unknown, live: unknown, current = "0.0.0", platform = "win32", arch = "x64") =>
  u.checkForUpdate({ current, platform, arch, fetchFn: fake(primary, live) });

test("semantic version order, including pre-releases", () => {
  const order = ["0.0.0", "0.0.1-alpha", "0.0.1-alpha.1", "0.0.1-alpha.beta", "0.0.1-beta.2", "0.0.1-beta.11", "0.0.1-rc.1", "0.0.1", "0.0.10", "1.0.0"];
  for (let i = 1; i < order.length; i++) {
    assert.equal(u.compareVersions(order[i], order[i - 1]), 1, order[i]);
    assert.equal(u.compareVersions(order[i - 1], order[i]), -1, order[i]);
  }
  assert.equal(u.compareVersions("1.0.0+a", "1.0.0+b"), 0);
  for (const bad of ["1.0", "v1.0.0", "01.0.0", "1.0.0-01", "latest", "", null]) assert.equal(u.parseVersion(bad), null, String(bad));
});

test("only safe https addresses", () => {
  assert.ok(u.isSafeHttps("https://github.com/a"));
  for (const bad of ["http://github.com/a", "https://user:p@github.com/a", "https://127.0.0.1/a", "https://2130706433/a", "https://[::1]/a", "https://localhost/a", "file:///x"]) {
    assert.equal(u.isSafeHttps(bad), false, bad);
  }
});

test("manifest is validated and cleaned", () => {
  const m = u.parseManifest(JSON.stringify(manifest()), "win32", "x64");
  assert.equal(m.notes, "Fixed things\nSafe");
  assert.equal(m.releaseDate, "2026-12-26");
  for (const bad of [manifest("0.0.1", { softwareId: "other" }), manifest("0.0.1", { softwareId: undefined }), manifest("0.0.1", { schemaVersion: 2 }), manifest("1.0"), [1]]) {
    assert.throws(() => u.parseManifest(JSON.stringify(bad), "win32", "x64"));
  }
  assert.throws(() => u.parseManifest("<html>", "win32", "x64"));
  assert.equal(u.parseManifest(JSON.stringify(manifest("0.0.1", { releasePage: "http://x.com" })), "win32", "x64").releasePage, "");
});

test("asset choice: variant, then universal, then main entry with a fitting arch", () => {
  const a = (name: string, arch?: string) => ({ url: `https://github.com/${name}`, arch });
  const entry = { ...a("main", "x64"), variants: { arm64: a("arm"), universal: a("uni") } };
  assert.match(u.selectAsset(entry, "arm64").url, /arm$/);
  assert.match(u.selectAsset(entry, "x64").url, /uni$/);
  assert.match(u.selectAsset(a("main", "x64"), "x64").url, /main$/);
  assert.match(u.selectAsset(a("main"), "arm64").url, /main$/);
  assert.equal(u.selectAsset(a("main", "x64"), "arm64"), null);
  assert.equal(u.selectAsset(undefined, "x64"), null);
  assert.match(u.parseManifest(JSON.stringify(manifest()), "darwin", "arm64").asset.url, /arm\.dmg$/);
  assert.equal(u.selectAsset({ url: "https://github.com/x" }, "x64").checksumStatus, "unavailable");
});

test("highest version wins from either source; a tie keeps the primary; one failure is ignored", async () => {
  let r = await check(manifest("0.0.1"), manifest("0.0.2"));
  assert.deepEqual([r.state, r.latest, r.source], ["available", "0.0.2", "live"]);
  r = await check(manifest("0.0.3"), manifest("0.0.2"));
  assert.deepEqual([r.latest, r.source], ["0.0.3", "primary"]);
  r = await check(manifest(), manifest());
  assert.deepEqual([r.source, r.asset.sha256], ["primary", SHA_A]);
  r = await check(new Error("down"), manifest());
  assert.deepEqual([r.state, r.source], ["available", "live"]);
  r = await check(manifest(), response("no", 404));
  assert.deepEqual([r.state, r.source], ["available", "primary"]);
});

test("both sources failing", async () => {
  const r = await check(new Error("down"), response("", 500));
  assert.equal(r.state, "error");
  assert.equal(r.error, "Could not reach the update server");
  assert.match(r.detail, /500/);
});

test("different checksums for one version is a conflict with no download", async () => {
  const r = await check(manifest("0.0.1"), manifest("0.0.1", {}, SHA_B));
  assert.equal(r.state, "conflict");
  assert.equal(r.asset, null);
  assert.ok(r.releasePage);
});

test("withdrawn tombstone, no downgrade, pre-releases", async () => {
  const gone = { version: "0.0.0" };
  assert.equal((await check(gone, gone)).state, "up-to-date");
  assert.equal((await check(gone, gone, "2.0.0")).state, "up-to-date");
  assert.equal((await check(manifest("0.0.1"), manifest("0.0.1"), "0.0.5")).state, "up-to-date");
  assert.equal((await check(manifest("0.0.1"), manifest("0.0.1"), "0.0.1")).state, "up-to-date");
  assert.equal((await check(manifest("0.0.2-beta.1"), gone, "0.0.1")).state, "up-to-date");
  assert.equal((await check(manifest("0.0.2-beta.2"), gone, "0.0.2-beta.1")).state, "available");
});

test("oversized and silent servers are dropped", async () => {
  let r = await check("x".repeat(u.MAX_BYTES + 1), manifest());
  assert.equal(r.source, "live");
  r = await u.checkForUpdate({ current: "0.0.0", platform: "win32", arch: "x64", timeoutMs: 30, fetchFn: () => new Promise(() => {}) });
  assert.equal(r.state, "error");
});

test("real fetch: redirects are refused", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/go") res.writeHead(302, { location: "/ok" }).end();
    else res.end(JSON.stringify(manifest()));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = (server.address() as { port: number }).port;
  const run = (route: string) =>
    u.checkForUpdate({ current: "0.0.0", platform: "win32", arch: "x64", fetchFn: (_: string, init: RequestInit) => fetch(`http://127.0.0.1:${port}${route}`, init) });
  assert.equal((await run("/ok")).state, "available");
  assert.equal((await run("/go")).state, "error");
  server.close();
});

test("service: one check at a time, remembered time, 12 hour interval, failures retried", async () => {
  const dataDir = tmp();
  let clock = 1_000_000;
  let calls = 0;
  let result: any = { state: "up-to-date", current: "0.0.0", source: "primary" };
  const make = () => createUpdateService({ version: "0.0.0", dataDir, now: () => clock, check: async () => (calls++, result) });
  const s = make();
  assert.equal(s.isDue(), true);
  await Promise.all([s.check(), s.check()]);
  assert.equal(calls, 1);
  assert.equal(make().status().lastCheckedAt, clock);
  clock += EVERY_MS - 1;
  assert.equal(s.isDue(), false);
  clock += 1;
  assert.equal(s.isDue(), true);
  result = { state: "error", current: "0.0.0", error: "x" };
  await s.check();
  assert.equal(s.isDue(), true);
});

function harness(result: any, response = 0) {
  const handlers: Record<string, (e: any) => any> = {};
  const opened: string[] = [];
  const boxes: any[] = [];
  const api = registerUpdates({
    app: { getVersion: () => "0.0.0", getPath: () => tmp() },
    ipcMain: { handle: (name: string, fn: any) => (handlers[name] = fn) },
    dialog: { showMessageBox: async (o: any) => (boxes.push(o), { response }) },
    shell: { openExternal: async (url: string) => opened.push(url) },
    getWindow: () => null,
    isOwnUrl: (url: string) => url === "http://127.0.0.1:3000/",
    check: async () => result,
  });
  return { api, handlers, opened, boxes };
}

test("IPC refuses other pages; the menu action reports and opens the release page", async () => {
  const h = harness({ state: "available", current: "0.0.0", latest: "0.0.1", releasePage: "https://github.com/r", notes: "n" });
  const event = (url: string) => ({ senderFrame: { url } });
  assert.throws(() => h.handlers["updates:check"](event("https://evil.example/")), /Not allowed/);
  assert.equal((await h.handlers["updates:check"](event("http://127.0.0.1:3000/"))).latest, "0.0.1");
  await h.api.checkFromMenu();
  assert.deepEqual(h.opened, ["https://github.com/r"]);
  const failed = harness({ state: "error", current: "0.0.0", error: u.UNREACHABLE });
  await failed.api.checkFromMenu();
  assert.equal(failed.boxes[0].message, u.UNREACHABLE);
  assert.deepEqual(failed.opened, []);
});
