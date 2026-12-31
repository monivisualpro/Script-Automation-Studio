/** Runs setup-nvidia.ps1 (download, SHA-256 check, extract) for the Settings button. Windows only. */
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";

const state = { running: false, done: false, ok: false, log: [] as string[] };
export const nvidiaStatus = () => ({ ...state, supported: process.platform === "win32", log: state.log.slice(-8) });

export function startNvidiaSetup(scriptPath: string, engineRoot: string, run: typeof spawn = spawn) {
  if (state.running) return nvidiaStatus();
  // copied out first: PowerShell cannot read a file inside the packaged app
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nvidia-setup-"));
  const copy = path.join(dir, "setup-nvidia.ps1");
  fs.writeFileSync(copy, fs.readFileSync(scriptPath));
  Object.assign(state, { running: true, done: false, ok: false, log: ["Starting…"] });
  const add = (chunk: unknown) => state.log.push(...String(chunk).split(/\r?\n/).filter(Boolean));
  const finish = (ok: boolean) => {
    if (!state.running) return;
    Object.assign(state, { running: false, done: true, ok });
    fs.rmSync(dir, { recursive: true, force: true });
  };
  const child = run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", copy, "-Root", engineRoot], { windowsHide: true });
  child.stdout?.on("data", add);
  child.stderr?.on("data", add);
  child.on("error", (e) => { add(e.message); finish(false); });
  child.on("close", (code) => finish(code === 0));
  return nvidiaStatus();
}
