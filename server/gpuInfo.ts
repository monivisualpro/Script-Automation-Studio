import { execFile } from "child_process";
import { parseNvidiaSmi, type GpuInfo } from "../src/lib/memoryEstimate.ts";

let cached: GpuInfo | null = null;
let lastRefresh = 0;
let refreshing = false;

/** Asks nvidia-smi (ships with the NVIDIA driver) for the first GPU. Resolves to null when there is none. */
export function detectGpu(timeoutMs = 3000): Promise<GpuInfo | null> {
  return new Promise((resolve) => {
    try {
      execFile(
        "nvidia-smi",
        ["--query-gpu=name,memory.total,memory.free", "--format=csv,noheader,nounits"],
        { timeout: timeoutMs, windowsHide: true },
        (err, stdout) => {
          if (err) return resolve(null);
          const gpus = parseNvidiaSmi(String(stdout));
          // the card with the most memory is the one a user would load a model on
          resolve(gpus.sort((a, b) => b.totalMb - a.totalMb)[0] ?? null);
        }
      );
    } catch {
      resolve(null);
    }
  });
}

/** Last known GPU info; refreshes in the background at most every 15 seconds (status polling must stay instant). */
export function getCachedGpu(): GpuInfo | null {
  if (!refreshing && Date.now() - lastRefresh > 15000) {
    refreshing = true;
    detectGpu()
      .then((g) => {
        cached = g;
      })
      .finally(() => {
        lastRefresh = Date.now();
        refreshing = false;
      });
  }
  return cached;
}
