/** Live RAM, GPU, CPU and disk numbers, and unloading of models. */
import fs from "fs";
import os from "os";
import { execFile } from "child_process";
import { getLocalEngineStatus, stopLocalEngine } from "./localEngine.ts";

const OLLAMA = "http://127.0.0.1:11434";

export function parseNvidiaSmi(out: string) {
  const [name, used, total, load, temp] = (out.trim().split("\n")[0] || "").split(",").map((s) => s.trim());
  const mb = 1024 * 1024;
  return name && Number(total) > 0 ? { name, used: Number(used) * mb, total: Number(total) * mb, load: Number(load), temp: Number(temp) } : null;
}
const gpu = () =>
  new Promise<ReturnType<typeof parseNvidiaSmi>>((resolve) => {
    execFile("nvidia-smi", ["--query-gpu=name,memory.used,memory.total,utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"], { timeout: 3000, windowsHide: true }, (err, out) => resolve(err ? null : parseNvidiaSmi(String(out))));
  });

const busyTime = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return { idle: a.idle + c.times.idle, total: a.total + t }; }, { idle: 0, total: 0 });

async function ollamaLoaded(): Promise<string[]> {
  try {
    const res = await fetch(`${OLLAMA}/api/ps`, { redirect: "error", signal: AbortSignal.timeout(1500) });
    return ((await res.json()) as any).models.map((m: any) => String(m.name));
  } catch {
    return [];
  }
}

export async function readResources() {
  const before = busyTime();
  await new Promise((r) => setTimeout(r, 250));
  const after = busyTime();
  const engine = getLocalEngineStatus();
  let disk: { free: number; total: number } | null = null;
  try {
    const d = await fs.promises.statfs(engine.modelsDir);
    disk = { free: d.bavail * d.bsize, total: d.blocks * d.bsize };
  } catch {
    disk = null;
  }
  const running = engine.processState === "running" || engine.processState === "starting";
  return {
    ram: { used: os.totalmem() - os.freemem(), total: os.totalmem() },
    cpu: { percent: Math.round(100 * (1 - (after.idle - before.idle) / Math.max(1, after.total - before.total))), threads: os.cpus().length, name: os.cpus()[0]?.model || "" },
    gpu: await gpu(),
    disk,
    loaded: [...(running && engine.activeModel ? [`Built-in engine: ${String(engine.activeModel).split(/[\\/]/).pop()}`] : []), ...(await ollamaLoaded()).map((m) => `Ollama: ${m}`)],
  };
}

/** "vram" stops the built-in engine; "all" also asks Ollama to drop its models. */
export async function unloadModels(scope: "vram" | "all") {
  await stopLocalEngine();
  if (scope !== "all") return;
  for (const model of await ollamaLoaded()) {
    await fetch(`${OLLAMA}/api/generate`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model, keep_alive: 0 }) });
  }
}
