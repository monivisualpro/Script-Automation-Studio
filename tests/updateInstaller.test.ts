import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const i = require("../electron/updateInstaller.cjs");
const { createUpdateService } = require("../electron/updateService.cjs");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "inst-"));
const BODY = Buffer.from("pretend installer ".repeat(100));
const SHA = crypto.createHash("sha256").update(BODY).digest("hex");
const URL_OK = "https://github.com/o/r/releases/download/v0.0.1/Setup.exe";
const asset = (extra: Record<string, unknown> = {}) => ({ url: URL_OK, fileName: "Setup.exe", sha256: SHA, sizeBytes: BODY.length, ...extra });
const ok = () => new Response(BODY);
/** never answers until aborted */
const hang = () => new Promise<Response>(() => {});

function make(extra: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const log: string[] = [];
  const tempRoot = tmp();
  const answers: Array<() => any> = [];
  const installer = i.createInstaller({
    tempRoot, platform: "win32", env: {}, retryDelays: [1, 2, 3, 4],
    fetchFn: async (url: string) => (calls.push(url), (answers.shift() || ok)()),
    spawn: (file: string, args: string[]) => {
      log.push([`spawn ${path.basename(file)}`, ...args].join(" "));
      return { once: (event: string, fn: () => void) => event === "spawn" && setImmediate(fn), unref() {} };
    },
    shell: { openPath: async (f: string) => (log.push(`open ${path.basename(f)}`), "") },
    quit: () => log.push("quit"),
    relaunch: (p: string) => log.push(`relaunch ${p}`),
    ...extra,
  });
  const dir = path.join(tempRoot, "script-automation-studio-update", "0.0.1");
  return { installer, calls, log, answers, dir };
}
const files = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

test("host allow-list", () => {
  assert.ok(i.isAllowedUrl(URL_OK));
  assert.ok(i.isAllowedUrl("https://release-assets.githubusercontent.com/x"));
  for (const bad of ["http://github.com/x", "https://github.com.evil.com/x", "https://evilgithub.com/x", "https://github.com:444/x", "https://u@github.com/x"]) {
    assert.equal(i.isAllowedUrl(bad), false, bad);
  }
});

test("asset rules: checksum, extension, safe file name", () => {
  assert.equal(i.checkAsset(asset({ sha256: "" }), "win32").ok, false);
  assert.equal(i.checkAsset(asset({ fileName: "x.sh" }), "win32").ok, false);
  assert.equal(i.checkAsset(asset(), "darwin").ok, false);
  assert.equal(i.checkAsset(asset({ fileName: "../../..\\evil name;.exe" }), "win32").fileName, "evil name_.exe");
  assert.ok(i.checkAsset(asset({ fileName: "a.AppImage" }), "linux").ok);
});

test("downloads, verifies, reuses a finished file, installs only on request", async () => {
  const t = make();
  const run = t.installer.start(asset(), "0.0.1");
  t.installer.start(asset(), "0.0.1"); // one download at a time
  await run;
  assert.equal(t.installer.status().state, "ready");
  assert.equal(t.calls.length, 1);
  assert.deepEqual(files(t.dir), ["Setup.exe"]);
  assert.deepEqual(t.log, []);
  t.installer.reset();
  await t.installer.start(asset(), "0.0.1");
  assert.equal(t.calls.length, 1);
  assert.equal((await t.installer.install()).ok, true);
  assert.deepEqual(t.log, ["spawn Setup.exe --updated /S --force-run", "quit"]);
});

test("a portable copy gets the visible setup, not a silent install", async () => {
  const t = make({ env: { PORTABLE_EXECUTABLE_FILE: "C:/x.exe" } });
  await t.installer.start(asset(), "0.0.1");
  await t.installer.install();
  assert.deepEqual(t.log, ["spawn Setup.exe", "quit"]);
});

test("redirects are checked at every hop", async () => {
  const redirect = (to: string) => () => new Response(null, { status: 302, headers: { location: to } });
  const good = make();
  good.answers.push(redirect("https://objects.githubusercontent.com/file"));
  await good.installer.start(asset(), "0.0.1");
  assert.equal(good.installer.status().state, "ready");
  const bad = make();
  bad.answers.push(redirect("https://evil.example/file"));
  await bad.installer.start(asset(), "0.0.1", { auto: true });
  assert.match(bad.installer.status().error, /not allowed/);
  assert.equal(bad.calls.length, 1);
});

test("SHA-256 mismatch deletes the file and is not retried", async () => {
  const t = make();
  await t.installer.start(asset({ sha256: "c".repeat(64) }), "0.0.1", { auto: true });
  assert.equal(t.installer.status().state, "error");
  assert.match(t.installer.status().error, /checksum/);
  assert.equal(t.calls.length, 1);
  assert.deepEqual(files(t.dir), []);
});

test("a file changed after verification is deleted, never started", async () => {
  const t = make();
  await t.installer.start(asset(), "0.0.1");
  fs.appendFileSync(path.join(t.dir, "Setup.exe"), "x");
  assert.equal((await t.installer.install()).ok, false);
  assert.deepEqual(t.log, []);
  assert.deepEqual(files(t.dir), []);
});

test("automatic downloads retry network failures with backoff; manual ones do not", async () => {
  assert.deepEqual(i.RETRY_DELAYS, [5000, 20000, 60000, 180000]);
  const fail = () => Promise.reject(new Error("offline"));
  const seen: number[] = [];
  const t = make({ emit: (s: any) => s.state === "retrying" && seen.push(s.attempt) });
  t.answers.push(fail, () => new Response("", { status: 503 }));
  await t.installer.start(asset(), "0.0.1", { auto: true });
  assert.equal(t.installer.status().state, "ready");
  assert.deepEqual(seen, [1, 2]);
  const gaveUp = make();
  gaveUp.answers.push(fail, fail, fail, fail, fail);
  await gaveUp.installer.start(asset(), "0.0.1", { auto: true });
  assert.equal(gaveUp.calls.length, 5);
  assert.equal(gaveUp.installer.status().state, "error");
  const manual = make();
  manual.answers.push(fail);
  await manual.installer.start(asset(), "0.0.1");
  assert.equal(manual.calls.length, 1);
});

test("cancel and a stalled server", async () => {
  const t = make();
  t.answers.push(hang);
  const run = t.installer.start(asset(), "0.0.1", { auto: true });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(t.installer.cancel(), true);
  await run;
  assert.equal(t.installer.status().state, "cancelled");
  assert.deepEqual(files(t.dir), []);
  const slow = make({ stallMs: 20 });
  slow.answers.push(hang);
  await slow.installer.start(asset(), "0.0.1");
  assert.match(slow.installer.status().error, /stopped responding/);
});

test("install is refused while busy", async () => {
  let reason = "The app is still working on a task.";
  const t = make({ getBusyReason: () => reason });
  await t.installer.start(asset(), "0.0.1");
  const refused = await t.installer.install();
  assert.equal(refused.busy, true);
  assert.equal(t.installer.status().state, "ready");
  assert.deepEqual(t.log, []);
  reason = "";
  assert.equal((await t.installer.install()).ok, true);
});

test("macOS opens the dmg; Linux replaces the AppImage and relaunches", async () => {
  const mac = make({ platform: "darwin" });
  await mac.installer.start(asset({ url: URL_OK.replace("exe", "dmg"), fileName: "a.dmg" }), "0.0.1");
  await mac.installer.install();
  assert.deepEqual(mac.log, ["open a.dmg", "quit"]);
  const current = path.join(tmp(), "Current.AppImage");
  fs.writeFileSync(current, "old");
  const linux = make({ platform: "linux", env: { APPIMAGE: current } });
  await linux.installer.start(asset({ fileName: "New.AppImage" }), "0.0.1");
  await linux.installer.install();
  assert.deepEqual(fs.readFileSync(current), BODY);
  assert.deepEqual(linux.log, [`relaunch ${current}`, "quit"]);
});

function service(extra: Record<string, unknown> = {}, dataDir = tmp()) {
  const calls: string[] = [];
  const offer: any = { state: "available", current: "0.0.0", latest: "0.0.1", source: "primary", asset: asset() };
  let next = offer;
  let answer: () => any = ok;
  const s = createUpdateService({
    version: "0.0.0", dataDir, platform: "win32", check: async () => next,
    installerOptions: { tempRoot: tmp(), env: {}, fetchFn: async (url: string) => (calls.push(url), answer()) },
    ...extra,
  });
  const settle = async () => {
    for (let n = 0; n < 200 && ["downloading", "verifying", "retrying"].includes(s.status().download.state); n++) await new Promise((r) => setTimeout(r, 5));
  };
  return { s, calls, settle, dataDir, set: (v: any) => (next = v), respond: (f: () => any) => (answer = f) };
}

test("setting ON downloads by itself; OFF waits for Download", async () => {
  const on = service();
  await on.s.check();
  await on.settle();
  assert.equal(on.s.status().download.state, "ready");
  const off = service();
  off.s.setAutoDownload(false);
  await off.s.check();
  assert.equal(off.calls.length, 0);
  off.s.download();
  await off.settle();
  assert.equal(off.s.status().download.state, "ready");
  assert.equal(service({}, off.dataDir).s.status().autoDownload, false);
});

test("a cancelled version is not restarted automatically, even after a restart", async () => {
  const a = service();
  a.respond(hang);
  await a.s.check();
  for (let n = 0; n < 200 && !a.calls.length; n++) await new Promise((r) => setTimeout(r, 5));
  a.s.cancel();
  await a.s.check();
  assert.equal(a.calls.length, 1);
  const b = service({}, a.dataDir);
  await b.s.check();
  assert.equal(b.calls.length, 0);
  b.s.download();
  await b.settle();
  assert.equal(b.s.status().download.state, "ready");
});

test("Later keeps the file; a withdrawn release is dropped", async () => {
  const t = service();
  await t.s.check();
  await t.settle();
  t.s.later();
  assert.deepEqual([t.s.status().laterVersion, t.s.status().download.state], ["ready:0.0.1", "ready"]);
  t.set({ state: "error", current: "0.0.0", error: "offline" });
  await t.s.check();
  assert.equal(t.s.status().download.state, "ready");
  t.set({ state: "up-to-date", current: "0.0.0", latest: "0.0.0", source: "primary" });
  await t.s.check();
  assert.equal(t.s.status().download.state, "idle");
  assert.equal((await t.s.install()).ok, false);
});

test("cancel during a retry wait ends at once", async () => {
  const t = make({ retryDelays: [60000] });
  t.answers.push(() => Promise.reject(new Error("offline")));
  const run = t.installer.start(asset(), "0.0.1", { auto: true });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(t.installer.status().state, "retrying");
  t.installer.cancel();
  await run;
  assert.equal(t.installer.status().state, "cancelled");
});

test("menu: a ready update installs only when that button is chosen", async () => {
  const { registerUpdates } = require("../electron/updateService.cjs");
  let choice = "Later";
  const log: string[] = [];
  const api = registerUpdates({
    app: { getVersion: () => "0.0.0", getPath: () => tmp(), quit: () => log.push("quit"), relaunch() {} },
    ipcMain: { handle() {} },
    dialog: { showMessageBox: async (o: any) => ({ response: Math.max(0, o.buttons.indexOf(choice)) }) },
    shell: {}, getWindow: () => null, isOwnUrl: () => true,
    check: async () => ({ state: "available", current: "0.0.0", latest: "0.0.1", source: "primary", asset: asset() }),
    installerOptions: {
      tempRoot: tmp(), platform: "win32", env: {}, fetchFn: async () => ok(),
      spawn: () => (log.push("spawn"), { once: (e: string, f: () => void) => e === "spawn" && setImmediate(f), unref() {} }),
    },
  });
  await api.service.check();
  for (let n = 0; n < 200 && api.service.status().download.state !== "ready"; n++) await new Promise((r) => setTimeout(r, 5));
  await api.checkFromMenu();
  assert.deepEqual(log, []);
  choice = "Install and restart";
  await api.checkFromMenu();
  assert.deepEqual(log, ["spawn", "quit"]);
});
