"use strict";
/**
 * Downloads an approved installer, checks its SHA-256 and, only when asked, hands it to the operating system.
 * Ported from ImgSea's updateInstaller.cjs. Main process only; downloaded bytes are treated as untrusted.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ALLOWED_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "monivisualpro.web.app",
  "monivisualpro.firebaseapp.com",
  "moni-r2-worker.tahsinirshad7370.workers.dev",
]);
const EXTENSIONS = { win32: ".exe", darwin: ".dmg", linux: ".appimage" };
const RETRY_DELAYS = [5000, 20000, 60000, 180000];
const STALL_MS = 60000;
const MAX_DOWNLOAD_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const ACTIVE = ["downloading", "verifying", "retrying"];

class NetworkError extends Error {}

function isAllowedUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && ALLOWED_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

/** Everything that must be true before a byte is fetched. */
function checkAsset(asset, platform) {
  const fail = (error) => ({ ok: false, error });
  if (!asset) return fail("No installer is listed for this computer.");
  if (!isAllowedUrl(asset.url)) return fail("The download address is not on the allowed list.");
  if (!/^[a-f0-9]{64}$/i.test(asset.sha256 || "")) return fail("This release has no published checksum. Use the release page.");
  const ext = EXTENSIONS[platform];
  if (!ext) return fail("Automatic install is not supported on this system.");
  let raw = asset.fileName || "";
  try {
    raw = raw || decodeURIComponent(new URL(asset.url).pathname.split("/").pop() || "");
  } catch {
    return fail("The download address is not valid.");
  }
  const fileName = raw.split(/[\\/]/).pop().replace(/[^A-Za-z0-9._ ()-]/g, "_").replace(/^[.\s]+/, "").slice(-120);
  if (!fileName.toLowerCase().endsWith(ext)) return fail(`The installer for this system must be a ${ext} file.`);
  return { ok: true, url: asset.url, fileName, sha256: asset.sha256.toLowerCase(), size: asset.sizeBytes > 0 ? asset.sizeBytes : 0 };
}

async function sha256File(file, signal) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(file, { signal })) hash.update(chunk);
  return hash.digest("hex");
}

/** Rejects as soon as the signal aborts, even if the underlying promise never settles. */
function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/** Streams `url` into `dest`. Redirects are followed by hand so every hop is checked against the allow-list. */
async function downloadTo({ url, dest, size, signal, fetchFn, stallMs, onProgress }) {
  const attempt = new AbortController();
  const stop = () => attempt.abort(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => attempt.abort(new NetworkError("The download stopped responding.")), stallMs);
  };
  const network = async (promise) => {
    try {
      alive();
      return await abortable(promise, attempt.signal);
    } catch (err) {
      if (attempt.signal.aborted) throw attempt.signal.reason;
      throw new NetworkError(`Network error: ${err?.message || "connection lost"}`);
    }
  };
  let handle;
  try {
    let current = url;
    let res;
    for (let hop = 0; ; hop++) {
      if (!isAllowedUrl(current)) throw new Error("The download was redirected to an address that is not allowed.");
      res = await network(fetchFn(current, { redirect: "manual", signal: attempt.signal }));
      if (![301, 302, 303, 307, 308].includes(res.status)) break;
      const next = res.headers.get("location");
      if (!next || hop >= MAX_REDIRECTS) throw new Error("The download redirected too many times.");
      current = new URL(next, current).toString();
    }
    if (res.status !== 200) {
      const message = `The download server answered ${res.status}.`;
      throw res.status >= 500 || res.status === 408 || res.status === 429 ? new NetworkError(message) : new Error(message);
    }
    const limit = size || MAX_DOWNLOAD_BYTES;
    const total = size || Number(res.headers.get("content-length")) || 0;
    handle = await fs.promises.open(dest, "w", 0o600);
    const reader = res.body.getReader();
    let got = 0;
    for (;;) {
      const { done, value } = await network(reader.read());
      if (done) break;
      got += value.byteLength;
      if (got > limit) throw new Error("The download is larger than the release says, so it was stopped.");
      await handle.writeFile(value);
      onProgress(got, total);
    }
    if (size && got < size) throw new NetworkError("The download ended early.");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    attempt.abort(new Error("finished"));
    await handle?.close();
  }
}

function createInstaller({
  tempRoot,
  platform = process.platform,
  env = process.env,
  fetchFn = fetch,
  shell,
  spawn = require("child_process").spawn,
  quit,
  relaunch,
  getBusyReason = () => "",
  emit = () => {},
  retryDelays = RETRY_DELAYS,
  stallMs = STALL_MS,
}) {
  const root = path.join(tempRoot, "script-automation-studio-update");
  let status = { state: "idle" };
  let controller = null;
  let ready = null; // { file, sha256 }

  const set = (next) => {
    status = next;
    emit({ ...status });
  };

  /** A private folder of our own: on a shared temp directory another user must not be able to plant files in it. */
  async function privateDir(dir) {
    await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
    const info = await fs.promises.lstat(dir);
    if (!info.isDirectory() || (process.getuid && info.uid !== process.getuid())) throw new Error("The update folder is not safe to use.");
  }

  const sleep = (ms, signal) => {
    let timer;
    return abortable(new Promise((resolve) => (timer = setTimeout(resolve, ms))), signal).finally(() => clearTimeout(timer));
  };

  async function run(c, version, auto, own) {
    const signal = own.signal;
    const dir = path.join(root, version);
    const dest = path.join(dir, c.fileName);
    const part = `${dest}.${crypto.randomBytes(6).toString("hex")}.part`;
    // after cancel / a new download this run is stale and must not change what is shown
    const update = (patch) => {
      if (controller === own && !signal.aborted) set({ ...status, ...patch });
    };
    try {
      await privateDir(root);
      await privateDir(dir);
      let have = false;
      try {
        have = (await sha256File(dest, signal)) === c.sha256;
      } catch {
        have = false;
      }
      for (let attempt = 0; !have; attempt++) {
        try {
          let last = 0;
          await downloadTo({
            url: c.url, dest: part, size: c.size, signal, fetchFn, stallMs,
            onProgress: (downloaded, total) => {
              if (Date.now() - last < 200 && downloaded !== total) return;
              last = Date.now();
              update({ downloaded, total, percent: total ? Math.min(99, Math.floor((downloaded / total) * 100)) : 0 });
            },
          });
          update({ state: "verifying" });
          if ((await sha256File(part, signal)) !== c.sha256) {
            throw new Error("The downloaded file does not match the published checksum, so it was deleted.");
          }
          await fs.promises.rename(part, dest);
          have = true;
        } catch (err) {
          await fs.promises.rm(part, { force: true });
          const wait = retryDelays[attempt];
          if (signal.aborted || !auto || !(err instanceof NetworkError) || wait === undefined) throw err;
          update({ state: "retrying", retryInSeconds: Math.round(wait / 1000), attempt: attempt + 1 });
          await sleep(wait, signal);
          update({ state: "downloading", downloaded: 0, percent: 0 });
        }
      }
      if (controller !== own || signal.aborted) return;
      ready = { file: dest, sha256: c.sha256 };
      set({ state: "ready", version, percent: 100, auto });
      // installers of older versions are no longer needed
      for (const name of await fs.promises.readdir(root)) {
        if (name !== version) await fs.promises.rm(path.join(root, name), { recursive: true, force: true }).catch(() => {});
      }
    } catch (err) {
      await fs.promises.rm(part, { force: true }).catch(() => {});
      if (controller === own && !signal.aborted) set({ state: "error", version, error: err?.message || "The download failed.", auto });
    }
  }

  /** Returns a promise that settles when this download is over. A second call while one is running does nothing. */
  function start(asset, version, { auto = false } = {}) {
    if (ACTIVE.includes(status.state) || status.state === "installing") return Promise.resolve();
    if (status.state === "ready" && status.version === version && ready?.sha256 === asset?.sha256) return Promise.resolve();
    ready = null;
    const c = checkAsset(asset, platform);
    if (!c.ok || !/^[0-9A-Za-z.+-]{1,80}$/.test(version) || version.startsWith(".")) {
      set({ state: "error", version, error: c.ok ? "Invalid version number." : c.error, auto });
      return Promise.resolve();
    }
    controller = new AbortController();
    set({ state: "downloading", version, percent: 0, downloaded: 0, total: c.size, auto });
    return run(c, version, auto, controller);
  }

  function stopDownload(state) {
    if (!ACTIVE.includes(status.state)) return false;
    const version = status.version;
    controller.abort(new Error("cancelled"));
    set({ state, version });
    return true;
  }

  /** Forget any download or finished file, e.g. when the release was withdrawn or replaced. */
  function reset() {
    if (status.state === "installing") return;
    stopDownload("idle");
    ready = null;
    set({ state: "idle" });
  }

  async function install() {
    if (status.state !== "ready" || !ready) return { ok: false, error: "No verified update is ready." };
    const before = status;
    const { file, sha256 } = ready;
    const busy = () => {
      const reason = getBusyReason();
      return reason ? { ok: false, busy: true, error: `${reason} Install when it has finished.` } : null;
    };
    if (busy()) return busy();
    set({ ...before, state: "installing" });
    const deleteBad = async (bad) => {
      await fs.promises.rm(bad, { force: true }).catch(() => {});
      ready = null;
      const error = "The file changed after it was checked, so it was deleted and not started.";
      set({ state: "error", version: before.version, error });
      return { ok: false, error };
    };
    try {
      if ((await sha256File(file)) !== sha256) return await deleteBad(file);
      if (busy()) {
        set(before);
        return busy();
      }
      if (platform === "win32") {
        await new Promise((resolve, reject) => {
          // Installed copy: update silently in place, then start the app again (electron-builder NSIS switches).
          // Portable copy: show the normal setup, because it installs a separate copy.
          const args = env.PORTABLE_EXECUTABLE_FILE ? [] : ["--updated", "/S", "--force-run"];
          const child = spawn(file, args, { detached: true, stdio: "ignore" });
          child.once("error", reject);
          child.once("spawn", () => {
            child.unref();
            resolve();
          });
        });
      } else if (platform === "darwin") {
        const error = await shell.openPath(file);
        if (error) throw new Error(error);
      } else {
        let target = file;
        if (env.APPIMAGE) {
          const next = `${env.APPIMAGE}.new`;
          await fs.promises.copyFile(file, next);
          if ((await sha256File(next)) !== sha256) return await deleteBad(next);
          await fs.promises.chmod(next, 0o755);
          await fs.promises.rename(next, env.APPIMAGE);
          target = env.APPIMAGE;
        } else await fs.promises.chmod(file, 0o700);
        relaunch(target); // starts after this copy has closed, so the single-instance lock is free
      }
      quit();
      return { ok: true };
    } catch (err) {
      set(before);
      return { ok: false, error: `Could not start the installer: ${err?.message || "unknown error"}` };
    }
  }

  return { start, cancel: () => stopDownload("cancelled"), reset, install, status: () => ({ ...status }) };
}

module.exports = { createInstaller, checkAsset, isAllowedUrl, sha256File, ALLOWED_HOSTS, RETRY_DELAYS };
