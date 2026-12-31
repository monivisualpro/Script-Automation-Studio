"use strict";
/** Main-process side of updates: scheduling, remembered check time, IPC and the Help menu action. */
const fs = require("fs");
const path = require("path");
const { checkForUpdate } = require("./updates.cjs");
const { createInstaller } = require("./updateInstaller.cjs");

const EVERY_MS = 12 * 60 * 60 * 1000;
const TICK_MS = 60 * 60 * 1000; // looked at hourly so a PC that slept still checks on time
const STARTUP_DELAY_MS = 5000;

function createUpdateService({ version, dataDir, platform = process.platform, arch = process.arch, check = checkForUpdate, now = Date.now, emit = () => {}, installerOptions = {} }) {
  const file = path.join(dataDir, "update-settings.json");
  let saved = {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (parsed && typeof parsed === "object") saved = parsed;
  } catch {
    // first run, or a damaged file: start fresh
  }
  let state = {
    state: "idle",
    current: version,
    lastCheckedAt: Number(saved.lastCheckedAt) || 0,
    source: typeof saved.source === "string" ? saved.source : "",
  };
  let running = null;
  let timers = [];
  let offer = null; // what the last successful check found; downloads only ever use this
  let notice = null; // the offer (or conflict) the cards show
  let dismissed = ""; // version the person answered "Later" for (this session)

  const snapshot = () => ({
    ...state,
    autoDownload: saved.autoDownload !== false,
    checkOnStart: saved.checkOnStart !== false,
    prerelease: saved.prerelease === true,
    download: installer.status(),
    update: notice,
    laterVersion: dismissed,
  });
  const notify = () => emit(snapshot());
  const installer = createInstaller({ tempRoot: require("os").tmpdir(), platform, ...installerOptions, emit: () => notify() });

  const publish = (next) => {
    state = next;
    notify();
  };

  const persist = () => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(saved, null, 2));
    } catch {
      // not being able to save must not break updates
    }
  };

  function autoDownload() {
    if (saved.autoDownload === false || !offer?.asset?.sha256 || saved.cancelledVersion === offer.latest) return;
    installer.start(offer.asset, offer.latest, { auto: true });
  }

  /** Drop a download that no longer matches what the servers offer (withdrawn, replaced, conflicting). */
  function applyResult(result) {
    const next = result.state === "available" ? result : null;
    notice = next || (result.state === "conflict" ? result : null);
    if (offer && (next?.latest !== offer.latest || next?.asset?.sha256 !== offer.asset?.sha256)) installer.reset();
    offer = next;
    autoDownload();
  }

  /** Only one check runs at a time; extra callers get the same answer. */
  function run() {
    if (running) return running;
    const before = state;
    publish({ ...before, checking: true });
    running = (async () => {
      let result;
      try {
        result = await check({ current: version, platform, arch, includePrerelease: saved.prerelease === true });
      } catch (err) {
        result = { state: "error", current: version, error: err?.message || "The update check failed." };
      }
      if (result.state === "error") {
        // a failed check does not count, so the next hourly tick tries again
        publish({ ...result, lastCheckedAt: before.lastCheckedAt, source: before.source });
      } else {
        publish({ ...result, lastCheckedAt: now() });
        saved.lastCheckedAt = state.lastCheckedAt;
        saved.source = state.source;
        persist();
        applyResult(result);
      }
      return snapshot();
    })().finally(() => {
      running = null;
    });
    return running;
  }

  const isDue = () => !state.lastCheckedAt || now() - state.lastCheckedAt >= EVERY_MS || now() < state.lastCheckedAt;

  function start() {
    if (timers.length) return;
    const tick = setInterval(() => {
      if (saved.checkOnStart !== false && isDue()) run();
    }, TICK_MS);
    const first = setTimeout(() => saved.checkOnStart !== false && run(), STARTUP_DELAY_MS);
    tick.unref?.();
    first.unref?.();
    timers = [first, tick];
  }

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  /** Manual download: also lifts an earlier cancel. */
  function download() {
    if (!offer?.asset) return snapshot();
    delete saved.cancelledVersion;
    persist();
    installer.start(offer.asset, offer.latest);
    return snapshot();
  }

  function cancel() {
    const { version: cancelled } = installer.status();
    if (installer.cancel()) {
      saved.cancelledVersion = cancelled;
      persist();
    }
    return snapshot();
  }

  function setAutoDownload(on) {
    saved.autoDownload = on === true;
    persist();
    if (saved.autoDownload) autoDownload();
    else if (installer.status().auto && installer.status().state !== "ready") installer.cancel();
    notify();
    return snapshot();
  }

  function setOption(option) {
    const { name, on } = option || {};
    if (name !== "checkOnStart" && name !== "prerelease") return snapshot();
    saved[name] = on === true;
    persist();
    notify();
    if (name === "prerelease") run();
    return snapshot();
  }

  function later() {
    const { state: now, version: downloading } = installer.status();
    const isReady = now === "ready";
    dismissed = `${isReady ? "ready" : "offer"}:${isReady || now === "downloading" ? downloading : notice?.latest || ""}`;
    notify();
    return snapshot();
  }

  return { check: run, isDue, start, stop, download, cancel, later, setAutoDownload, setOption, install: installer.install, status: snapshot };
}

/** Connects the service to the window (IPC) and returns the action behind Help > Check for Updates. */
function registerUpdates({ app, ipcMain, dialog, shell, getWindow, isOwnUrl, check, getServerBusyReason = () => "", installerOptions = {}, onState = () => {} }) {
  let uiBusy = false;
  const service = createUpdateService({
    version: app.getVersion(),
    dataDir: app.getPath("userData"),
    check,
    installerOptions: {
      shell,
      quit: () => app.quit(),
      relaunch: (execPath) => app.relaunch({ execPath, args: [] }),
      getBusyReason: () => (uiBusy ? "The assistant is still working." : getServerBusyReason()),
      ...installerOptions,
    },
    emit: (s) => {
      onState(s);
      const win = getWindow();
      if (win && !win.isDestroyed()) win.webContents.send("updates:state", s);
    },
  });
  const guard = (fn) => (event, arg) => {
    if (!isOwnUrl(event.senderFrame?.url || "")) throw new Error("Not allowed.");
    return fn(arg);
  };
  ipcMain.handle("updates:get-state", guard(() => service.status()));
  ipcMain.handle("updates:check", guard(() => service.check()));
  ipcMain.handle("updates:download", guard(() => service.download()));
  ipcMain.handle("updates:cancel", guard(() => service.cancel()));
  ipcMain.handle("updates:install", guard(() => service.install()));
  ipcMain.handle("updates:set-option", guard((option) => service.setOption(option)));
  ipcMain.handle("updates:later", guard(() => service.later()));
  ipcMain.handle("updates:set-auto-download", guard((on) => service.setAutoDownload(on)));
  ipcMain.handle("updates:set-busy", guard((busy) => {
    uiBusy = busy === true;
  }));

  const ask = (options) => {
    const win = getWindow();
    return win && !win.isDestroyed() ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options);
  };

  /** What "Install and restart" will really do on this computer. */
  function installNote() {
    const platform = installerOptions.platform || process.platform;
    const env = installerOptions.env || process.env;
    if (platform === "darwin") return "The app will close and open the disk image. Drag the app onto Applications to replace the old one. The build is unsigned, so macOS may ask you to allow it.";
    if (platform === "linux") return env.APPIMAGE ? "The AppImage is replaced and the app restarts." : "The app will close and run the downloaded AppImage. Your installed copy is not replaced.";
    return env.PORTABLE_EXECUTABLE_FILE
      ? "You are using the portable version. The setup installs a separate copy and leaves this portable file as it is."
      : "The app will close, install the update and open again by itself.";
  }

  async function checkFromMenu() {
    const r = await service.check();
    const d = r.download;
    const found = r.state === "available" || r.state === "conflict";
    const buttons = [];
    let message = r.state === "error" ? r.error : `You are up to date (version ${r.current}).`;
    let detail = [r.warning, r.detail, found ? r.notes?.slice(0, 1500) : ""];
    if (found) {
      message = `Version ${r.latest} is available (you have ${r.current}).`;
      if (d.state === "ready") {
        message = `Version ${d.version} is downloaded and verified.`;
        detail = [installNote()];
        buttons.push(["Install and restart", installNow], ["Later", () => service.later()]);
      } else if (["downloading", "verifying", "retrying"].includes(d.state)) {
        detail = [`Downloading: ${d.percent || 0}%. Choose this menu item again to see progress.`];
        buttons.push(["Cancel download", () => service.cancel()]);
      } else if (r.asset?.sha256) {
        if (d.state === "error") detail.unshift(d.error);
        buttons.push(["Download", () => service.download()]);
      }
      if (r.releasePage) buttons.push(["Open release page", () => shell.openExternal(r.releasePage)]);
    }
    if (!buttons.some(([label]) => label === "Later")) buttons.push(["Close", () => {}]);
    const { response } = await ask({
      type: r.state === "error" || r.state === "conflict" ? "warning" : "info",
      title: "Software update",
      message,
      detail: detail.filter(Boolean).join("\n\n"),
      buttons: buttons.map(([label]) => label),
      defaultId: 0,
      cancelId: buttons.findIndex(([label]) => label === "Later" || label === "Close"),
    });
    await buttons[response]?.[1]();
  }

  async function installNow() {
    const result = await service.install();
    if (!result.ok) await ask({ type: "warning", title: "Software update", message: result.error, buttons: ["Close"] });
  }

  const setUiBusy = (busy) => {
    uiBusy = busy === true;
  };

  return { service, checkFromMenu, setUiBusy };
}

module.exports = { createUpdateService, registerUpdates, EVERY_MS };
