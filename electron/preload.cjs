const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopApp", {
  isElectron: true,
  platform: process.platform,
  updates: {
    getState: () => ipcRenderer.invoke("updates:get-state"),
    check: () => ipcRenderer.invoke("updates:check"),
    download: () => ipcRenderer.invoke("updates:download"),
    cancel: () => ipcRenderer.invoke("updates:cancel"),
    install: () => ipcRenderer.invoke("updates:install"),
    later: () => ipcRenderer.invoke("updates:later"),
    setAutoDownload: (on) => ipcRenderer.invoke("updates:set-auto-download", on === true),
    setOption: (name, on) => ipcRenderer.invoke("updates:set-option", { name, on: on === true }),
    setBusy: (busy) => ipcRenderer.invoke("updates:set-busy", busy === true),
    onState: (callback) => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on("updates:state", listener);
      return () => ipcRenderer.removeListener("updates:state", listener);
    },
  },
});
