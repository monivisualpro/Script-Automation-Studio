import fs from "fs";
import os from "os";
import path from "path";
import { getCachedGpu } from "./gpuInfo.ts";
import type { GpuInfo } from "../src/lib/memoryEstimate.ts";
import { spawn, ChildProcess } from "child_process";
import { Readable } from "stream";
import { validateSafeExternalUrl } from "./urlValidator.js";

export const LOCAL_ENGINE_ROOT = path.resolve(process.cwd(), "local-engine");
export const LOCAL_ENGINE_CONFIG_PATH = path.resolve(LOCAL_ENGINE_ROOT, "config.json");

/**
 * The engine folder is the one place that holds `bin/` (llama-server + DLLs) and `models/` (.gguf files).
 * By default it is `<app>/local-engine`; the user can point it at any folder (another drive, a shared AI folder...).
 * config.json always stays in the default folder so the choice survives restarts.
 */
export function getEngineRootDir(): string {
  const cfg = readLocalEngineConfig();
  const candidate = (cfg.customEngineDir || process.env.LOCAL_ENGINE_DIR || "").trim();
  if (candidate) {
    const resolved = resolveUserDirectoryInput(candidate);
    try {
      if (resolved && fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) return resolved;
    } catch {
      // fall through to the default folder
    }
  }
  return LOCAL_ENGINE_ROOT;
}
export function getEngineBinDir(): string {
  return path.resolve(getEngineRootDir(), "bin");
}
export function getDefaultModelsDir(): string {
  return path.resolve(getEngineRootDir(), "models");
}
/** `skills/` sits next to `bin/` and `models/` in the Local Engine Folder. */
export function getSkillsDir(): string {
  return path.resolve(getEngineRootDir(), "skills");
}
/** History of generated scripts and storyboards lives in `history/` next to bin, models and skills. */
export function getHistoryDir(): string {
  return path.resolve(getEngineRootDir(), "history");
}
export function getCustomEngineDir(): string | null {
  const root = getEngineRootDir();
  return root === LOCAL_ENGINE_ROOT ? null : root;
}

export type ComputeMode = "gpu" | "cpu";

export interface DetectedModelFile {
  fileName: string;
  relativePath: string;
  sizeBytes: number;
  sizeFormatted: string;
  /** Matching vision projector (mmproj) file, relative to the models folder. Set = the model can read images. */
  mmprojPath?: string;
}

export interface EngineDownloadItem {
  id: string;
  label: string;
  description: string;
  url: string;
  recommendedFor: string;
}

export interface QwenModelCatalogItem {
  id: string;
  name: string;
  fileName: string;
  sizeLabel: string;
  ramRequirement: string;
  url: string;
  description: string;
}

export interface DownloadProgressState {
  active: boolean;
  fileName: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  error: string | null;
  completedFile: string | null;
}

export type StartupPhase =
  | "idle"
  | "spawning"
  | "loading_model"
  | "creating_context"
  | "warming_up"
  | "ready"
  | "error";

export interface EngineStartupProgress {
  phase: StartupPhase;
  percent: number;
  stageLabel: string;
  latestLog: string | null;
}

export interface LocalEngineStatus {
  rootDir: string;
  customEngineDir: string | null;
  skillsDir: string;
  gpu: GpuInfo | null;
  binDir: string;
  modelsDir: string;
  defaultModelsDir: string;
  customModelsDir: string | null;
  binaryFound: boolean;
  binaryPath: string | null;
  binaryName: string | null;
  models: DetectedModelFile[];
  processState: "stopped" | "starting" | "running" | "error";
  activePort: number;
  activeBaseUrl: string;
  activeModel: string | null;
  activeModelRelativePath: string | null;
  computeMode: ComputeMode;
  gpuLayers: number;
  contextSize: number;
  lastError: string | null;
  startupProgress: EngineStartupProgress;
  logs: string[];
  download: DownloadProgressState;
  engineDownloads: EngineDownloadItem[];
  qwenCatalog: QwenModelCatalogItem[];
}

export const ENGINE_DOWNLOADS: EngineDownloadItem[] = [
  {
    id: "win-vulkan-b12202",
    label: "llama-b12202-bin-win-vulkan-x64.zip",
    description: "Windows 64-bit Vulkan Engine (works on NVIDIA, AMD & Intel GPUs + CPU fallback).",
    url: "https://github.com/ggml-org/llama.cpp/releases/download/b12202/llama-b12202-bin-win-vulkan-x64.zip",
    recommendedFor: "Windows GPU & CPU",
  },
  {
    id: "llama-cpp-all-releases",
    label: "All llama.cpp Releases (macOS / Linux / CPU AVX2)",
    description: "Choose Apple Silicon (arm64), Linux Ubuntu Vulkan/CPU, or Windows CPU-only ZIP/tarballs.",
    url: "https://github.com/ggml-org/llama.cpp/releases",
    recommendedFor: "macOS / Linux / Other",
  },
];

export const QWEN_MODEL_CATALOG: QwenModelCatalogItem[] = [
  {
    id: "qwen2.5-3b-q4km",
    name: "Qwen 2.5 3B Instruct (Q4_K_M)",
    fileName: "qwen2.5-3b-instruct-q4_k_m.gguf",
    sizeLabel: "~2.1 GB",
    ramRequirement: "4+ GB VRAM / RAM (Fastest CPU & Laptop GPU)",
    url: "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf",
    description: "Ultra-fast lightweight Qwen model for CPU or entry-level GPUs.",
  },
  {
    id: "qwen3-4b-q4km",
    name: "Qwen 3 4B (Q4_K_M)",
    fileName: "Qwen3-4B-Q4_K_M.gguf",
    sizeLabel: "~2.5 GB",
    ramRequirement: "4-6 GB VRAM / RAM",
    url: "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf",
    description: "Modern Qwen 3 reasoning & scriptwriting quality in a compact footprint.",
  },
  {
    id: "qwen2.5-7b-q4km",
    name: "Qwen 2.5 7B Instruct (Q4_K_M)",
    fileName: "Qwen2.5-7B-Instruct-Q4_K_M.gguf",
    sizeLabel: "~4.7 GB",
    ramRequirement: "6-8 GB VRAM / 12+ GB RAM (Recommended)",
    url: "https://huggingface.co/bartowski/Qwen2.5-7B-Instruct-GGUF/resolve/main/Qwen2.5-7B-Instruct-Q4_K_M.gguf",
    description: "Best balance of creativity, Urdu/English fluency, and JSON reliability.",
  },
  {
    id: "qwen2.5-14b-q4km",
    name: "Qwen 2.5 14B Instruct (Q4_K_M)",
    fileName: "Qwen2.5-14B-Instruct-Q4_K_M.gguf",
    sizeLabel: "~9.0 GB",
    ramRequirement: "12-16 GB VRAM (use context 8192 or lower on a 16 GB card)",
    url: "https://huggingface.co/bartowski/Qwen2.5-14B-Instruct-GGUF/resolve/main/Qwen2.5-14B-Instruct-Q4_K_M.gguf",
    description: "Highest quality Qwen that still fits a 16 GB GPU. Loading takes a few minutes the first time.",
  },
  {
    id: "qwen3-8b-q4km",
    name: "Qwen 3 8B (Q4_K_M)",
    fileName: "Qwen3-8B-Q4_K_M.gguf",
    sizeLabel: "~5.0 GB",
    ramRequirement: "8+ GB VRAM / 16 GB RAM",
    url: "https://huggingface.co/Qwen/Qwen3-8B-GGUF/resolve/main/Qwen3-8B-Q4_K_M.gguf",
    description: "Flagship 8B Qwen 3 model for high-retention storytelling and SEO prompts.",
  },
];

let engineProcess: ChildProcess | null = null;
let processState: "stopped" | "starting" | "running" | "error" = "stopped";
let activePort = 1279;
let activeModel: string | null = null;
let activeModelRelativePath: string | null = null;
let activeComputeMode: ComputeMode = "gpu";
let activeGpuLayers = 99;
let activeContextSize = 8192;
let lastError: string | null = null;
let logBuffer: string[] = [];
let startupProgress: EngineStartupProgress = {
  phase: "idle",
  percent: 0,
  stageLabel: "Engine stopped",
  latestLog: null,
};

let activeDownloadAbort: AbortController | null = null;
let downloadStarting = false;
let downloadState: DownloadProgressState = {
  active: false,
  fileName: "",
  downloadedBytes: 0,
  totalBytes: 0,
  percent: 0,
  error: null,
  completedFile: null,
};

function updateProgressAtLeast(phase: StartupPhase, minPercent: number, stageLabel: string): void {
  if (processState === "error" || processState === "stopped") return;
  startupProgress = {
    phase,
    percent: Math.max(startupProgress.percent, Math.min(99, minPercent)),
    stageLabel,
    latestLog: startupProgress.latestLog,
  };
}

function inspectLogForProgressAndErrors(cleaned: string): void {
  // Detect common llama-server runtime errors early for clear UI diagnostics
  if (/out of memory|failed to allocate|vk::OutOfDeviceMemory|CUDA error.*out of memory|not enough memory|unable to allocate buffer/i.test(cleaned)) {
    lastError =
      "Out of GPU VRAM or system RAM while loading the model. The app retries automatically with a smaller context and fewer GPU layers; if it still fails, close other GPU apps, lower Context Size to 4096, use CPU Only (-ngl 0), or choose a smaller Q4_K_M model.";
  } else if (/invalid magic|failed to load model|unknown model architecture|gguf_init_from_file.*failed|not a valid gguf/i.test(cleaned)) {
    lastError =
      "Failed to parse GGUF model file (it may be incomplete, corrupted, or unsupported). Try re-downloading the .gguf file.";
  } else if (/address already in use|EADDRINUSE|bind.*failed|unable to bind/i.test(cleaned)) {
    lastError = `Port ${activePort} is already in use by another process. Close conflicting apps or stop the previous engine first.`;
  } else if (/cannot open shared object|error while loading shared libraries|0xc0000135|The code execution cannot proceed because/i.test(cleaned)) {
    lastError =
      "Missing runtime DLL/shared library alongside llama-server. Ensure ALL files from the llama.cpp release archive were extracted into local-engine/bin/.";
  } else if (/failed to initialize vulkan|vulkan.*error|no vulkan devices found/i.test(cleaned)) {
    lastError =
      "Vulkan GPU backend failed to initialize. Update GPU drivers or switch Compute Mode to 'CPU Only (-ngl 0)'.";
  } else if (/^error:\s+/i.test(cleaned) || /\[ERROR\]/i.test(cleaned)) {
    if (!lastError) {
      lastError = cleaned.replace(/^\[?error\]?:?\s*/i, "");
    }
  }

  if (processState !== "starting") return;

  // Parse llama-server startup stages
  const offloadMatch = cleaned.match(/offloaded\s+(\d+)\s*\/\s*(\d+)\s+layers/i);
  if (offloadMatch) {
    const done = Number(offloadMatch[1]);
    const total = Math.max(1, Number(offloadMatch[2]));
    const pct = 35 + Math.round((done / total) * 38);
    updateProgressAtLeast(
      "loading_model",
      pct,
      `Offloading model layers (${done}/${total})...`
    );
    return;
  }

  if (/ggml_vulkan|ggml_cuda|using .* backend|found \d+ (vulkan|cuda|metal) device/i.test(cleaned)) {
    updateProgressAtLeast("spawning", 22, "Initializing GPU / compute backend...");
  } else if (/llama_model_load|llm_load_print_meta|print_info:|general\.architecture/i.test(cleaned)) {
    updateProgressAtLeast("loading_model", 32, "Reading GGUF metadata & model architecture...");
  } else if (/load_tensors:|loading model tensors|model_load/i.test(cleaned)) {
    updateProgressAtLeast("loading_model", 45, "Loading model weights into memory...");
  } else if (/llama_context:|llama_kv_cache|creating n_seq_max|kv_self|graph_reserve/i.test(cleaned)) {
    updateProgressAtLeast(
      "creating_context",
      82,
      `Allocating KV cache & ${activeContextSize}-token context...`
    );
  } else if (/server is listening|HTTP server listening|all slots are idle/i.test(cleaned)) {
    updateProgressAtLeast("warming_up", 94, "Verifying local HTTP API endpoint...");
  }
}

function appendLog(line: string): void {
  const cleaned = line.replace(/\r/g, "").trim();
  if (!cleaned) return;

  // llama.cpp prints progress dots ("....") while streaming tensors
  if (/^\.+$/.test(cleaned)) {
    if (processState === "starting") {
      const nextPct = Math.min(76, Math.max(38, startupProgress.percent + 2));
      startupProgress = {
        phase: "loading_model",
        percent: nextPct,
        stageLabel: "Loading model weights into VRAM/RAM...",
        latestLog: startupProgress.latestLog || "Streaming GGUF tensors...",
      };
    }
    return;
  }

  startupProgress.latestLog = cleaned;
  inspectLogForProgressAndErrors(cleaned);

  logBuffer.push(cleaned);
  if (logBuffer.length > 80) {
    logBuffer = logBuffer.slice(-80);
  }
}

function ingestProcessChunk(chunk: Buffer): void {
  const text = chunk.toString("utf8");
  for (const line of text.split(/\r?\n/)) {
    appendLog(line);
  }
}

export function ensureLocalEngineDirs(): void {
  try {
    fs.mkdirSync(getEngineBinDir(), { recursive: true });
    fs.mkdirSync(getDefaultModelsDir(), { recursive: true });
    fs.mkdirSync(getSkillsDir(), { recursive: true });
  } catch (err) {
    console.warn("Could not initialize local-engine directories:", err);
  }
}

interface LocalEngineDiskConfig {
  customEngineDir?: string | null;
  customModelsDir?: string | null;
}

function readLocalEngineConfig(): LocalEngineDiskConfig {
  try {
    if (!fs.existsSync(LOCAL_ENGINE_CONFIG_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(LOCAL_ENGINE_CONFIG_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalEngineConfig(config: LocalEngineDiskConfig): void {
  ensureLocalEngineDirs();
  fs.writeFileSync(LOCAL_ENGINE_CONFIG_PATH, JSON.stringify(config, null, 2), "utf8");
}

function resolveUserDirectoryInput(rawDir: string): string {
  let cleaned = (rawDir || "").trim();
  // Strip accidental quotes copied via Windows "Copy as path"
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned) return "";
  if (cleaned === "~") {
    return os.homedir();
  }
  if (cleaned.startsWith("~/") || cleaned.startsWith("~\\")) {
    return path.resolve(os.homedir(), cleaned.slice(2));
  }
  return path.resolve(cleaned);
}

function isPathInsideDir(childPath: string, parentDir: string): boolean {
  const rel = path.relative(parentDir, childPath);
  return Boolean(rel) && !rel.startsWith("..") && !path.isAbsolute(rel);
}

export function getCustomModelsDir(): string | null {
  const cfg = readLocalEngineConfig();
  const candidate = (cfg.customModelsDir || process.env.LOCAL_MODELS_DIR || "").trim();
  if (!candidate) return null;
  const resolved = resolveUserDirectoryInput(candidate);
  if (resolved && fs.existsSync(resolved)) {
    try {
      if (fs.statSync(resolved).isDirectory()) {
        return resolved;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function getActiveModelsDir(): string {
  return getCustomModelsDir() || getDefaultModelsDir();
}

/**
 * Choose the engine folder. It must be an existing folder; `bin/` and `models/` are created inside it when missing,
 * so the user can simply create/pick an empty folder and drop llama.cpp + .gguf files into the two sub-folders.
 * An empty path switches back to the default `local-engine` folder.
 */
export function setCustomEngineDirectory(rawDirPath: string): LocalEngineStatus {
  const trimmed = (rawDirPath || "").trim();
  const cfg = readLocalEngineConfig();
  if (!trimmed) {
    delete cfg.customEngineDir;
    writeLocalEngineConfig(cfg);
    ensureLocalEngineDirs();
    return getLocalEngineStatus();
  }
  const resolved = resolveUserDirectoryInput(trimmed);
  if (!resolved || !fs.existsSync(resolved)) {
    throw new Error(`Folder does not exist: "${resolved || trimmed}". Create it first or pick an existing folder.`);
  }
  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch (err: any) {
    throw new Error(`Unable to read folder "${resolved}": ${err?.message || "access denied"}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`"${resolved}" is a file, not a folder.`);
  }
  try {
    fs.mkdirSync(path.join(resolved, "bin"), { recursive: true });
    fs.mkdirSync(path.join(resolved, "models"), { recursive: true });
    fs.mkdirSync(path.join(resolved, "skills"), { recursive: true });
  } catch (err: any) {
    throw new Error(`Could not create bin/, models/ and skills/ inside "${resolved}": ${err?.message || "permission denied"}`);
  }
  cfg.customEngineDir = resolved;
  writeLocalEngineConfig(cfg);
  return getLocalEngineStatus();
}

export function setCustomModelsDirectory(rawDirPath: string): LocalEngineStatus {
  const trimmed = (rawDirPath || "").trim();
  if (!trimmed) {
    const cfg = readLocalEngineConfig();
    delete cfg.customModelsDir;
    writeLocalEngineConfig(cfg);
    return getLocalEngineStatus();
  }

  const resolved = resolveUserDirectoryInput(trimmed);
  if (!resolved || !fs.existsSync(resolved)) {
    throw new Error(`Folder does not exist: "${resolved || trimmed}". Please check the path and try again.`);
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch (err: any) {
    throw new Error(`Unable to read folder "${resolved}": ${err?.message || "access denied"}`);
  }

  if (!stat.isDirectory()) {
    throw new Error(`"${resolved}" is a file, not a folder. Please paste the folder path containing your .gguf models.`);
  }

  const cfg = readLocalEngineConfig();
  cfg.customModelsDir = resolved;
  writeLocalEngineConfig(cfg);
  return getLocalEngineStatus();
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function findFilesRecursive(
  baseDir: string,
  predicate: (fileName: string, fullPath: string) => boolean,
  maxDepth = 3,
  currentDepth = 0
): string[] {
  if (!fs.existsSync(baseDir) || currentDepth > maxDepth) return [];
  const results: string[] = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(baseDir, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const entry of entries) {
    const fullPath = path.join(baseDir, entry.name);
    if (entry.isFile()) {
      if (predicate(entry.name, fullPath)) {
        results.push(fullPath);
      }
    } else if (entry.isDirectory() && !entry.name.startsWith(".")) {
      results.push(...findFilesRecursive(fullPath, predicate, maxDepth, currentDepth + 1));
    }
  }
  return results;
}

export function findEngineBinary(): string | null {
  ensureLocalEngineDirs();
  const targetNames =
    process.platform === "win32"
      ? ["llama-server.exe", "server.exe"]
      : ["llama-server", "llama-cli"];

  // Search bin/ first, then root local-engine/ (excluding models/)
  const binMatches = findFilesRecursive(
    getEngineBinDir(),
    (name) => targetNames.includes(name.toLowerCase()),
    3
  );

  if (binMatches.length > 0) {
    // Prefer llama-server binary specifically
    const preferred = binMatches.find((p) =>
      path.basename(p).toLowerCase().startsWith("llama-server")
    );
    return preferred || binMatches[0];
  }

  // Fallback check if user extracted directly inside local-engine/
  const engineRoot = getEngineRootDir();
  const rootEntries = fs.existsSync(engineRoot)
    ? fs.readdirSync(engineRoot, { withFileTypes: true })
    : [];
  for (const entry of rootEntries) {
    if (entry.name === "models" || entry.name === "bin") continue;
    const p = path.join(engineRoot, entry.name);
    if (entry.isFile() && targetNames.includes(entry.name.toLowerCase())) {
      return p;
    }
    if (entry.isDirectory()) {
      const sub = findFilesRecursive(
        p,
        (name) => targetNames.includes(name.toLowerCase()),
        2
      );
      if (sub.length > 0) return sub[0];
    }
  }

  return null;
}

export function isProjectorFile(fileName: string): boolean {
  return /mmproj/i.test(fileName.split("/").pop() || "");
}

/** Model name without quantisation / precision / shard tags, e.g. "qwen2 5 vl 7b instruct". */
function modelFamily(relativePath: string): string {
  return (relativePath.split("/").pop() || "")
    .toLowerCase()
    .replace(/\.gguf$/, "")
    .replace(/-\d{5}-of-\d{5}$/, "")
    .replace(/mmproj/g, " ")
    .replace(/(^|[-_. ])(i?q\d(_[a-z0-9]+)*|bf16|fp?16|f32|model)(?=$|[-_. ])/g, " ")
    .split(/[-_. ]+/)
    .filter(Boolean)
    .join(" ");
}

/**
 * Which mmproj belongs to a model: it must sit in the same folder (the LM Studio layout). In a folder holding several
 * different models the names must match, so a projector is never attached to the wrong model.
 */
export function findProjectorFor(modelPath: string, allPaths: string[]): string | undefined {
  const folder = (p: string) => p.slice(0, p.lastIndexOf("/") + 1);
  const here = allPaths.filter((p) => folder(p) === folder(modelPath));
  const families = new Set(here.filter((p) => !isProjectorFile(p)).map(modelFamily));
  const family = ` ${modelFamily(modelPath)} `;
  const scored = here
    .filter(isProjectorFile)
    .map((p) => {
      const name = modelFamily(p);
      const named = name && (family.startsWith(` ${name} `) || ` ${name} `.startsWith(family));
      const score = named ? name.length + 1 : families.size === 1 ? 0 : -1;
      return { p, score, f16: /f(p)?16/i.test(p) ? 1 : 0 };
    })
    .filter((c) => c.score >= 0)
    .sort((a, b) => b.score - a.score || b.f16 - a.f16 || a.p.localeCompare(b.p));
  return scored[0]?.p;
}

export function listDetectedModels(): DetectedModelFile[] {
  ensureLocalEngineDirs();
  const activeDir = getActiveModelsDir();
  const files = findFilesRecursive(
    activeDir,
    (name) =>
      name.toLowerCase().endsWith(".gguf") &&
      !name.toLowerCase().endsWith(".part") &&
      !name.toLowerCase().endsWith(".tmp"),
    4
  );

  const relative = (fullPath: string) => path.relative(activeDir, fullPath).replace(/\\/g, "/");
  const allPaths = files.map(relative);

  // mmproj files are not models of their own: they are attached to their model below
  return files
    .filter((fullPath) => !isProjectorFile(path.basename(fullPath)))
    .map((fullPath) => {
      const stat = fs.statSync(fullPath);
      return {
        fileName: path.basename(fullPath),
        relativePath: relative(fullPath),
        sizeBytes: stat.size,
        sizeFormatted: formatBytes(stat.size),
        mmprojPath: findProjectorFor(relative(fullPath), allPaths),
      };
    })
    .sort((a, b) => a.fileName.localeCompare(b.fileName));
}

export function getLocalEngineStatus(): LocalEngineStatus {
  const binaryPath = findEngineBinary();
  const models = listDetectedModels();
  const customModelsDir = getCustomModelsDir();
  const activeModelsDir = customModelsDir || getDefaultModelsDir();

  return {
    rootDir: getEngineRootDir(),
    customEngineDir: getCustomEngineDir(),
    skillsDir: getSkillsDir(),
    gpu: getCachedGpu(),
    binDir: getEngineBinDir(),
    modelsDir: activeModelsDir,
    defaultModelsDir: getDefaultModelsDir(),
    customModelsDir,
    binaryFound: Boolean(binaryPath),
    binaryPath: binaryPath ? path.relative(getEngineRootDir(), binaryPath).replace(/\\/g, "/") : null,
    binaryName: binaryPath ? path.basename(binaryPath) : null,
    models,
    processState,
    activePort,
    activeBaseUrl: `http://127.0.0.1:${activePort}/v1`,
    activeModel,
    activeModelRelativePath,
    computeMode: activeComputeMode,
    gpuLayers: activeGpuLayers,
    contextSize: activeContextSize,
    lastError,
    startupProgress: { ...startupProgress },
    logs: [...logBuffer],
    download: { ...downloadState },
    engineDownloads: ENGINE_DOWNLOADS,
    qwenCatalog: QWEN_MODEL_CATALOG,
  };
}

async function waitForServerHealthy(port: number, proc: ChildProcess, timeoutMs = 90000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (proc.exitCode !== null || processState === "stopped" || processState === "error" || engineProcess !== proc) {
      return false;
    }
    try {
      const res = await fetch(`http://127.0.0.1:${port}/v1/models`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        return true;
      }
    } catch {
      // Server still loading model into VRAM/RAM
      if (processState === "starting") {
        const elapsed = Date.now() - start;
        if (elapsed > 2500 && startupProgress.percent < 28) {
          updateProgressAtLeast("loading_model", 28, "Loading GGUF model into memory...");
        } else if (startupProgress.percent >= 28 && startupProgress.percent < 90) {
          startupProgress.percent = Math.min(90, startupProgress.percent + 1);
        }
      }
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return false;
}

export async function startLocalEngine(options: {
  modelRelativePath: string;
  computeMode?: ComputeMode;
  gpuLayers?: number;
  contextSize?: number;
  threads?: number;
  port?: number;
  waitForHealthy?: boolean;
}): Promise<LocalEngineStatus> {
  const binaryPath = findEngineBinary();
  if (!binaryPath) {
    throw new Error(
      "llama-server executable was not found. Please download llama-b12202-bin-win-vulkan-x64.zip (or OS equivalent) and extract it into the 'local-engine/bin' folder."
    );
  }

  // Ensure executable permission on Linux / macOS
  if (process.platform !== "win32") {
    try {
      fs.chmodSync(binaryPath, 0o755);
    } catch {
      // Ignore if already executable or read-only
    }
  }

  const activeModelsDir = getActiveModelsDir();
  const requestedRel = (options.modelRelativePath || "").trim();
  if (!requestedRel) {
    throw new Error(`Please select a .gguf model file from ${activeModelsDir}.`);
  }

  // Strictly prevent path traversal outside the active models directory
  const resolvedModelPath = path.resolve(activeModelsDir, requestedRel);
  if (
    !isPathInsideDir(resolvedModelPath, activeModelsDir) ||
    !resolvedModelPath.toLowerCase().endsWith(".gguf") ||
    !fs.existsSync(resolvedModelPath)
  ) {
    throw new Error(`Selected .gguf model file was not found inside ${activeModelsDir}.`);
  }

  if (isProjectorFile(path.basename(resolvedModelPath))) {
    throw new Error("That file is a vision add-on (mmproj), not a model. Select the model; its mmproj is loaded automatically.");
  }
  const mmprojRel = listDetectedModels().find((m) => path.resolve(activeModelsDir, m.relativePath) === resolvedModelPath)?.mmprojPath;
  const mmprojPath = mmprojRel ? path.resolve(activeModelsDir, mmprojRel) : undefined;

  const mode: ComputeMode = options.computeMode === "cpu" ? "cpu" : "gpu";
  const gpuLayers =
    mode === "cpu"
      ? 0
      : Math.max(0, Math.min(999, Number.isFinite(Number(options.gpuLayers)) ? Number(options.gpuLayers) : 99));
  const ctxSize = Math.max(1024, Math.min(65536, Number(options.contextSize) || 8192));
  const port = Math.max(1024, Math.min(65535, Number(options.port) || 1279));
  const threads = Number(options.threads);

  // Stop any previously running built-in engine first
  await stopLocalEngine();

  activePort = port;
  activeModel = path.basename(resolvedModelPath);
  activeModelRelativePath = requestedRel.replace(/\\/g, "/");
  activeComputeMode = mode;
  activeGpuLayers = gpuLayers;
  activeContextSize = ctxSize;
  lastError = null;
  logBuffer = [];
  processState = "starting";
  startupProgress = {
    phase: "spawning",
    percent: 10,
    stageLabel: `Launching ${path.basename(binaryPath)} (${mode.toUpperCase()} mode)...`,
    latestLog: null,
  };

  const modelBytes = (() => {
    try {
      return fs.statSync(resolvedModelPath).size;
    } catch {
      return 0;
    }
  })();

  detectedLayerCount = null;
  spawnEngine({
    binaryPath,
    modelPath: resolvedModelPath,
    mmprojPath,
    mode,
    gpuLayers,
    ctxSize,
    port,
    threads,
    modelBytes,
    retryLevel: 0,
  });

  if (options.waitForHealthy === false) {
    // Non-blocking start so the frontend can immediately poll live loading progress & logs
    return getLocalEngineStatus();
  }

  // Blocking start: follow the engine through any automatic low-memory retries until it settles.
  while (processState === "starting") {
    await new Promise((r) => setTimeout(r, 500));
  }
  if (processState === "running") {
    return getLocalEngineStatus();
  }
  throw new Error(lastError || "Built-in engine exited during startup. Check logs or switch between GPU and CPU mode.");
}

interface SpawnParams {
  binaryPath: string;
  modelPath: string;
  mmprojPath?: string;
  mode: ComputeMode;
  gpuLayers: number;
  ctxSize: number;
  port: number;
  threads: number;
  modelBytes: number;
  retryLevel: number;
}

let detectedLayerCount: number | null = null;

/**
 * How long a model may take to load before we give up. Big GGUF files (a 14B Q4 is ~9 GB) can easily need
 * several minutes on a normal disk, so the limit grows with the file size instead of a fixed 90 seconds.
 */
export function startupTimeoutMs(modelBytes: number): number {
  const gb = Math.max(0, modelBytes) / (1024 * 1024 * 1024);
  return Math.round(Math.min(15 * 60_000, Math.max(4 * 60_000, 120_000 + gb * 45_000)));
}

const LOW_MEMORY_RE = /out of memory|failed to allocate|OutOfDeviceMemory|OutOfHostMemory|unable to allocate|not enough memory|cudaMalloc failed|ErrorOutOfDeviceMemory/i;

/**
 * Gentler settings for a retry after an out-of-memory failure:
 *  retry 1 -> context capped at 4096 (the KV cache shrinks a lot)
 *  retry 2 -> only ~65% of the layers on the GPU (rest in RAM), context 4096
 */
export function lowMemoryFallback(
  level: number,
  current: { gpuLayers: number; ctxSize: number },
  layerCount: number | null
): { gpuLayers: number; ctxSize: number } | null {
  if (level === 0) {
    return { gpuLayers: current.gpuLayers, ctxSize: Math.min(current.ctxSize, 4096) };
  }
  if (level === 1) {
    const total = layerCount && layerCount > 0 ? layerCount : 40;
    const onGpu = current.gpuLayers >= 999 || current.gpuLayers > total ? total : current.gpuLayers;
    return { gpuLayers: Math.max(1, Math.floor(onGpu * 0.65)), ctxSize: Math.min(current.ctxSize, 4096) };
  }
  return null;
}

function spawnEngine(p: SpawnParams): void {
  const args: string[] = [
    "-m",
    p.modelPath,
    "--host",
    "127.0.0.1",
    "--port",
    String(p.port),
    "-ngl",
    String(p.gpuLayers),
    "-c",
    String(p.ctxSize),
    // One slot only: newer llama-server builds default to 4 parallel slots, which multiplies the KV cache
    // memory and splits the context window into four small pieces.
    "-np",
    "1",
    "--alias",
    path.basename(p.modelPath),
  ];

  if (p.mmprojPath) {
    args.push("--mmproj", p.mmprojPath);
    appendLog(`[Launcher] Vision enabled with ${path.basename(p.mmprojPath)}`);
  }

  if (Number.isFinite(p.threads) && p.threads >= 1 && p.threads <= 128) {
    args.push("-t", String(Math.floor(p.threads)));
  }

  appendLog(
    `[Launcher] Starting ${path.basename(p.binaryPath)} in ${p.mode.toUpperCase()} mode (-ngl ${p.gpuLayers}, ctx ${p.ctxSize}) on port ${p.port}${
      p.retryLevel > 0 ? ` (automatic low-memory retry ${p.retryLevel})` : ""
    }...`
  );

  const child = spawn(p.binaryPath, args, {
    cwd: path.dirname(p.binaryPath),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  engineProcess = child;
  activeGpuLayers = p.gpuLayers;
  activeContextSize = p.ctxSize;

  const onChunk = (chunk: Buffer) => {
    const text = chunk.toString("utf8");
    const m = text.match(/n_layer\s*=\s*(\d+)/i);
    if (m) detectedLayerCount = Number(m[1]);
    ingestProcessChunk(chunk);
  };
  child.stdout?.on("data", onChunk);
  child.stderr?.on("data", onChunk);

  child.on("error", (err) => {
    lastError = `Failed to launch engine binary: ${err.message}`;
    processState = "error";
    startupProgress = {
      phase: "error",
      percent: startupProgress.percent,
      stageLabel: "Failed to start llama-server executable",
      latestLog: lastError,
    };
    engineProcess = null;
    appendLog(`[ERROR] ${lastError}`);
  });

  child.on("exit", (code, signal) => {
    if (engineProcess !== child) return;
    engineProcess = null;
    if (processState === "stopped") {
      appendLog(`[Launcher] Engine stopped (code=${code ?? "null"}, signal=${signal ?? "none"}).`);
      return;
    }
    if (code !== 0) {
      // Out of memory while loading? Retry automatically with a smaller footprint instead of giving up.
      const wasStarting = processState === "starting";
      const oom = LOW_MEMORY_RE.test(lastError || "") || logBuffer.slice(-25).some((l) => LOW_MEMORY_RE.test(l));
      if (wasStarting && oom && p.mode === "gpu") {
        const next = lowMemoryFallback(p.retryLevel, { gpuLayers: p.gpuLayers, ctxSize: p.ctxSize }, detectedLayerCount);
        if (next) {
          appendLog(
            `[Launcher] The GPU ran out of memory while loading. Retrying with -ngl ${next.gpuLayers} and context ${next.ctxSize}...`
          );
          lastError = null;
          startupProgress = {
            phase: "spawning",
            percent: 12,
            stageLabel: `Low on VRAM - retrying with ${next.gpuLayers} GPU layers & ${next.ctxSize} context...`,
            latestLog: null,
          };
          setTimeout(() => {
            if (processState === "starting") spawnEngine({ ...p, ...next, retryLevel: p.retryLevel + 1 });
          }, 800);
          return;
        }
      }
      // A wrong or unsupported mmproj must not stop the model itself from working.
      if (wasStarting && !oom && p.mmprojPath && logBuffer.slice(-25).some((l) => /mmproj|mtmd|clip_/i.test(l) && /error|fail|invalid|unsupported|mismatch/i.test(l))) {
        appendLog("[Launcher] The vision file could not be loaded. Retrying without it (text only)...");
        lastError = null;
        setTimeout(() => {
          if (processState === "starting") spawnEngine({ ...p, mmprojPath: undefined });
        }, 800);
        return;
      }
      lastError =
        lastError ||
        `Engine exited unexpectedly (code ${code ?? signal}). Try switching to CPU Only (-ngl 0) if GPU VRAM/Vulkan drivers are incompatible.`;
      processState = "error";
      startupProgress = {
        phase: "error",
        percent: startupProgress.percent,
        stageLabel: `Engine exited with error (code ${code ?? signal})`,
        latestLog: lastError,
      };
    } else {
      processState = "stopped";
      startupProgress = { phase: "idle", percent: 0, stageLabel: "Engine stopped", latestLog: null };
    }
    appendLog(`[Launcher] Engine stopped (code=${code ?? "null"}, signal=${signal ?? "none"}).`);
  });

  const timeoutMs = startupTimeoutMs(p.modelBytes);
  void waitForServerHealthy(p.port, child, timeoutMs).then(async (healthy) => {
    if (engineProcess !== child) return; // replaced by a retry, stopped, or already exited
    if (healthy) {
      processState = "running";
      startupProgress = {
        phase: "ready",
        percent: 100,
        stageLabel: `Model loaded and listening on 127.0.0.1:${p.port}`,
        latestLog: `Ready: ${activeModel}`,
      };
      appendLog(`[Launcher] Model ready at http://127.0.0.1:${p.port}/v1`);
      return;
    }
    if (processState === "starting") {
      lastError =
        lastError ||
        `The model did not finish loading within ${Math.round(timeoutMs / 60000)} minutes. Check the engine log below, or try a smaller model / lower context / CPU Only mode.`;
      processState = "error";
      startupProgress = {
        phase: "error",
        percent: startupProgress.percent,
        stageLabel: "Model loading timed out or failed",
        latestLog: lastError,
      };
      appendLog(`[ERROR] ${lastError}`);
      // Do not leave a half-loaded llama-server running in the background holding VRAM.
      engineProcess = null;
      try {
        child.kill("SIGKILL");
      } catch {}
    }
  });
}

export async function stopLocalEngine(): Promise<void> {
  const proc = engineProcess;
  processState = "stopped";
  engineProcess = null;
  activeModel = null;
  activeModelRelativePath = null;
  startupProgress = {
    phase: "idle",
    percent: 0,
    stageLabel: "Engine stopped",
    latestLog: null,
  };

  if (!proc) return;

  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {}
      resolve();
    }, 3000);

    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });

    try {
      proc.kill("SIGTERM");
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

export async function startModelDownload(rawUrl: string, desiredFileName?: string): Promise<DownloadProgressState> {
  ensureLocalEngineDirs();
  if (downloadState.active || downloadStarting) {
    throw new Error(`Another model download is already in progress (${downloadState.fileName}).`);
  }
  downloadStarting = true;
  try {
    return await startModelDownloadInner(rawUrl, desiredFileName);
  } finally {
    downloadStarting = false;
  }
}

const MAX_DOWNLOAD_REDIRECTS = 5;

/** Follows redirects manually so EVERY hop is SSRF-validated and must stay on HTTPS. */
async function fetchWithValidatedRedirects(startUrl: string, signal: AbortSignal): Promise<Response> {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_DOWNLOAD_REDIRECTS; hop++) {
    const check = await validateSafeExternalUrl(current);
    if (!check.valid || !check.sanitizedUrl) {
      throw new Error(check.error || "Download redirected to a blocked address.");
    }
    if (new URL(check.sanitizedUrl).protocol !== "https:") {
      throw new Error("Download redirected to a non-HTTPS address.");
    }
    const response = await fetch(check.sanitizedUrl, {
      redirect: "manual",
      signal,
      headers: { "User-Agent": "script-automation-studio-local-engine" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`Download redirect (HTTP ${response.status}) had no Location header.`);
      try { await response.body?.cancel(); } catch {}
      current = new URL(location, check.sanitizedUrl).toString();
      continue;
    }
    return response;
  }
  throw new Error("Too many redirects while downloading the model.");
}

async function startModelDownloadInner(rawUrl: string, desiredFileName?: string): Promise<DownloadProgressState> {
  const urlCheck = await validateSafeExternalUrl(rawUrl);
  if (!urlCheck.valid || !urlCheck.sanitizedUrl) {
    throw new Error(urlCheck.error || "Invalid model download URL.");
  }

  const parsed = new URL(urlCheck.sanitizedUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Only secure HTTPS URLs are allowed for model downloads.");
  }

  const rawName = (desiredFileName || path.basename(parsed.pathname) || "model.gguf").split("?")[0];
  const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeName.toLowerCase().endsWith(".gguf")) {
    throw new Error("Model download URL must point to a .gguf model file.");
  }

  const activeModelsDir = getActiveModelsDir();
  const destPath = path.resolve(activeModelsDir, safeName);
  const partPath = `${destPath}.part`;
  if (!isPathInsideDir(destPath, activeModelsDir)) {
    throw new Error("Invalid model destination filename.");
  }

  const controller = new AbortController();
  activeDownloadAbort = controller;
  downloadState = {
    active: true,
    fileName: safeName,
    downloadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    error: null,
    completedFile: null,
  };

  // Run streaming download asynchronously so UI can poll progress cleanly
  (async () => {
    try {
      const response = await fetchWithValidatedRedirects(urlCheck.sanitizedUrl!, controller.signal);

      if (!response.ok || !response.body) {
        throw new Error(`Download failed with HTTP ${response.status} ${response.statusText}`);
      }

      const total = Number(response.headers.get("content-length") || "0");
      downloadState.totalBytes = Number.isFinite(total) ? total : 0;

      const fileStream = fs.createWriteStream(partPath);
      const bodyStream = Readable.fromWeb(response.body as any);

      await new Promise<void>((resolve, reject) => {
        // Close both ends on failure/cancel; otherwise Windows keeps the .part file locked (EBUSY)
        // and the partial file can never be cleaned up.
        const fail = (e: unknown) => {
          bodyStream.destroy();
          fileStream.destroy();
          reject(e);
        };
        controller.signal.addEventListener("abort", () => fail(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
        bodyStream.on("data", (chunk: Buffer) => {
          downloadState.downloadedBytes += chunk.length;
          if (downloadState.totalBytes > 0) {
            downloadState.percent = Math.min(
              99,
              Math.round((downloadState.downloadedBytes / downloadState.totalBytes) * 100)
            );
          }
        });
        bodyStream.on("error", fail);
        fileStream.on("error", fail);
        fileStream.on("finish", resolve);
        bodyStream.pipe(fileStream);
      });

      // A dropped connection can end the stream "cleanly" with fewer bytes than promised.
      // Never promote a truncated file to a model the engine will then fail to load.
      if (downloadState.totalBytes > 0 && downloadState.downloadedBytes < downloadState.totalBytes) {
        throw new Error(
          `Download incomplete (${downloadState.downloadedBytes} of ${downloadState.totalBytes} bytes). Please retry.`
        );
      }
      fs.renameSync(partPath, destPath);
      downloadState = {
        active: false,
        fileName: safeName,
        downloadedBytes: downloadState.downloadedBytes,
        totalBytes: downloadState.downloadedBytes,
        percent: 100,
        error: null,
        completedFile: safeName,
      };
    } catch (err: any) {
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch {}
      const aborted = err?.name === "AbortError";
      downloadState = {
        active: false,
        fileName: safeName,
        downloadedBytes: 0,
        totalBytes: 0,
        percent: 0,
        error: aborted ? "Download cancelled by user." : err?.message || "Model download failed.",
        completedFile: null,
      };
    } finally {
      activeDownloadAbort = null;
    }
  })();

  return { ...downloadState };
}

export function cancelModelDownload(): void {
  if (activeDownloadAbort) {
    activeDownloadAbort.abort();
    activeDownloadAbort = null;
  }
}
