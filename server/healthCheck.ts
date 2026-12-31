/** Read-only look at this computer for Settings > General. Changes nothing. */
import fs from "fs";
import os from "os";
import { getLocalEngineStatus } from "./localEngine.ts";

export interface HealthItem { ok: boolean; title: string; detail: string }
const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

export async function runHealthCheck(): Promise<HealthItem[]> {
  const engine = getLocalEngineStatus();
  const gpu: any = engine.gpu;
  const items: HealthItem[] = [
    { ok: Boolean(gpu?.name), title: `Graphics card: ${gpu?.name || "not detected"}`, detail: gpu?.name ? "Detected." : "The local engine can still run on the CPU, more slowly." },
    { ok: os.totalmem() >= 8 * 1024 ** 3, title: `Memory: ${gb(os.totalmem())} RAM`, detail: os.totalmem() >= 8 * 1024 ** 3 ? "Enough for small and medium models." : "Use small models." },
    { ok: engine.binaryFound, title: `Chat engine: ${engine.binaryName || "not found"}`, detail: engine.binaryFound ? "Ready to start." : "Choose the engine folder in Settings > AI & Engine (cloud models still work)." },
    { ok: engine.models.length > 0, title: `Local models: ${engine.models.length}`, detail: engine.modelsDir },
  ];
  try {
    const disk = await fs.promises.statfs(engine.modelsDir);
    const free = disk.bavail * disk.bsize;
    items.push({ ok: free >= 10 * 1024 ** 3, title: `Free space for models: ${gb(free)}`, detail: free >= 10 * 1024 ** 3 ? "Enough for more models." : "Low space for downloading models." });
  } catch {
    items.push({ ok: false, title: "Free space: unknown", detail: "The models folder could not be read." });
  }
  return items;
}
