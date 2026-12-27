/**
 * Rough "will this model fit in my graphics memory?" estimate for GGUF models run with llama.cpp.
 * Pure functions (no Node/React imports) so the server, the UI and the tests can all use them.
 *
 * Memory ~= model file size (the weights) + KV cache (grows with context length) + compute buffers.
 * The KV-cache cost per token depends on the model's size class; values below are for common GQA models
 * (Qwen2.5, Llama 3) with an f16 cache. The result is deliberately a little pessimistic.
 */

export interface GpuInfo {
  name: string;
  totalMb: number;
  freeMb: number;
}

export type FitVerdict = "fits" | "tight" | "too-big" | "unknown";

export interface MemoryEstimate {
  weightsMb: number;
  kvMb: number;
  overheadMb: number;
  totalMb: number;
}

const MB = 1024 * 1024;

/** Parameter count in billions from a file name such as "Qwen2.5-14B-Instruct-Q4_K_M.gguf", or null. */
export function parseParamsBillions(fileName: string): number | null {
  const m = /(?:^|[^0-9a-z])(\d{1,3}(?:\.\d+)?)\s*b(?![a-z])/i.exec(fileName.replace(/[_-]/g, " "));
  if (!m) return null;
  const v = parseFloat(m[1]);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** KV-cache bytes needed per context token. */
export function kvBytesPerToken(modelBytes: number, fileName = ""): number {
  const params = parseParamsBillions(fileName);
  const approxB = params ?? modelBytes / (0.6 * 1024 * 1024 * 1024); // Q4-ish files are ~0.6 GB per billion parameters
  if (approxB <= 0.7) return 12 * 1024;
  if (approxB <= 1.8) return 28 * 1024;
  if (approxB <= 4) return 40 * 1024;
  if (approxB <= 9) return 110 * 1024;
  if (approxB <= 16) return 200 * 1024;
  if (approxB <= 36) return 262 * 1024;
  return 330 * 1024;
}

export function estimateModelMemory(modelBytes: number, contextSize: number, fileName = ""): MemoryEstimate {
  const weightsMb = modelBytes / MB;
  const kvMb = (kvBytesPerToken(modelBytes, fileName) * Math.max(0, contextSize)) / MB;
  const overheadMb = 400 + weightsMb * 0.04;
  return { weightsMb, kvMb, overheadMb, totalMb: weightsMb + kvMb + overheadMb };
}

/** Compares the estimate with the memory that is free right now on the graphics card. */
export function memoryVerdict(estimate: MemoryEstimate, gpu: GpuInfo | null | undefined): FitVerdict {
  if (!gpu || !(gpu.totalMb > 0)) return "unknown";
  const free = gpu.freeMb > 0 ? gpu.freeMb : gpu.totalMb;
  if (estimate.totalMb > gpu.totalMb) return "too-big";
  if (estimate.totalMb <= free * 0.88) return "fits";
  if (estimate.totalMb <= free) return "tight";
  return "too-big";
}

export const CONTEXT_CHOICES = [16384, 8192, 4096, 2048] as const;

/** Largest context window that still fits comfortably; null when even the smallest does not fit (or no GPU info). */
export function suggestContext(modelBytes: number, gpu: GpuInfo | null | undefined, fileName = ""): number | null {
  if (!gpu) return null;
  for (const ctx of CONTEXT_CHOICES) {
    if (memoryVerdict(estimateModelMemory(modelBytes, ctx, fileName), gpu) === "fits") return ctx;
  }
  return null;
}

export function formatGb(mb: number): string {
  return `${(mb / 1024).toFixed(1)} GB`;
}

/** Parses `nvidia-smi --query-gpu=name,memory.total,memory.free --format=csv,noheader,nounits`. */
export function parseNvidiaSmi(output: string): GpuInfo[] {
  const gpus: GpuInfo[] = [];
  for (const line of output.split(/\r?\n/)) {
    const parts = line.split(",").map((p) => p.trim());
    if (parts.length < 3) continue;
    const total = parseInt(parts[parts.length - 2], 10);
    const free = parseInt(parts[parts.length - 1], 10);
    const name = parts.slice(0, parts.length - 2).join(", ");
    if (name && Number.isFinite(total) && total > 0) gpus.push({ name, totalMb: total, freeMb: Number.isFinite(free) ? free : 0 });
  }
  return gpus;
}
