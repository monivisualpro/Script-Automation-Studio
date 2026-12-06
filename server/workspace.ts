/**
 * Workspace manager: lets the AI read / search / edit a folder on this PC (like Claude Code or Bionic LLM Studio)
 * with hard safety rails.
 *
 *  - Every path is confined to the linked root (".." tricks, absolute paths and symlink escapes are refused).
 *  - Secrets (.env, private keys, .git internals) can never be read or written by the AI.
 *  - Writes and commands are two-step: `proposeChange()` returns a preview + actionId, nothing touches the disk
 *    until `applyChange(actionId)` is called (the UI does that after the user approves).
 *  - Every applied change is journaled so it can be undone.
 *
 * This module only depends on Node built-ins so it can be unit-tested in isolation.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

// ---------------------------------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------------------------------

export type WorkspaceKind = "linked" | "uploaded" | "app";

export interface WorkspaceRecord {
  id: string;
  name: string;
  rootPath: string;
  kind: WorkspaceKind;
  /** Hard lock: the AI can never change anything in this folder. */
  readOnly: boolean;
  /** Whether the AI may *propose* shell commands (each one still needs approval). Off by default. */
  allowCommands: boolean;
  createdAt: number;
  /** Bytes stored (uploaded workspaces only) for quota tracking. */
  bytes?: number;
}

export class WorkspaceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "WorkspaceError";
    this.status = status;
  }
}

export type ChangeRequest =
  | { tool: "write_file"; path: string; content: string }
  | { tool: "edit_file"; path: string; edits: Array<{ old: string; new: string }>; replaceAll?: boolean }
  | { tool: "delete_file"; path: string }
  | { tool: "move_file"; from: string; to: string }
  | { tool: "make_dir"; path: string }
  | { tool: "run_command"; command: string; timeoutSec?: number };

export interface ChangePreview {
  actionId: string;
  tool: ChangeRequest["tool"];
  summary: string;
  path?: string;
  command?: string;
  diff?: string;
  added?: number;
  removed?: number;
  risk: "low" | "medium" | "high";
  warnings: string[];
}

export interface ApplyResult {
  tool: ChangeRequest["tool"];
  summary: string;
  changeId?: string;
  undoable: boolean;
  output?: string;
  exitCode?: number | null;
  timedOut?: boolean;
}

interface PendingAction {
  id: string;
  wsId: string;
  req: ChangeRequest;
  createdAt: number;
}

interface JournalFile {
  path: string;
  existed: boolean;
  beforeB64: string | null;
  afterHash: string | null;
}

interface JournalEntry {
  id: string;
  wsId: string;
  ts: number;
  tool: ChangeRequest["tool"];
  summary: string;
  files: JournalFile[];
  move?: { from: string; to: string };
  createdDir?: string;
  undoable: boolean;
  undone?: boolean;
}

// ---------------------------------------------------------------------------------------------------------------------
// Limits & rules
// ---------------------------------------------------------------------------------------------------------------------

const MAX_READ_BYTES = 10 * 1024 * 1024;
const MAX_WRITE_CHARS = 2 * 1024 * 1024;
const MAX_JOURNAL_FILE_BYTES = 5 * 1024 * 1024;
const MAX_UPLOAD_FILE_BYTES = 5 * 1024 * 1024;
const MAX_UPLOAD_TOTAL_BYTES = 300 * 1024 * 1024;
const PENDING_TTL_MS = 30 * 60 * 1000;
const MAX_PENDING = 200;

/** Folders that are noise for a code assistant: never walked / searched / expanded in the tree. */
export const IGNORED_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "release", "out", ".next", ".nuxt", ".svelte-kit", ".turbo", ".cache",
  "coverage", "__pycache__", ".venv", "venv", "env", "target", ".idea", ".gradle", ".studio-data", "bin", "obj",
]);

/** Folders that may hold credentials or repo internals: no reading, no writing. */
const SENSITIVE_DIRS = new Set([".git", ".ssh", ".gnupg", ".aws", ".azure", ".kube", ".docker"]);

const BINARY_EXT = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "icns", "tiff", "psd", "ai", "mp3", "wav", "ogg", "flac", "aac",
  "mp4", "mov", "avi", "mkv", "webm", "zip", "7z", "rar", "tar", "gz", "bz2", "xz", "exe", "dll", "so", "dylib", "bin",
  "dat", "iso", "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "woff", "woff2", "ttf", "otf", "eot", "gguf", "onnx",
  "pt", "pth", "safetensors", "class", "jar", "pyc", "o", "a", "lib", "sqlite", "db",
]);


const MIME_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  ico: "image/x-icon", bmp: "image/bmp", avif: "image/avif", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf",
  otf: "font/otf", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", mp4: "video/mp4", webm: "video/webm",
  pdf: "application/pdf", txt: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8", csv: "text/plain; charset=utf-8",
  xml: "text/plain; charset=utf-8", map: "application/json; charset=utf-8",
};
const MAX_RAW_BYTES = 25 * 1024 * 1024;

const SYSTEM_DIRS_POSIX = ["/etc", "/bin", "/sbin", "/boot", "/dev", "/proc", "/sys", "/lib", "/lib64", "/usr", "/System", "/Library", "/private/etc"];
const BLOCKED_COMMAND_PATTERNS: RegExp[] = [
  /(^|[;&|\s])rm\s+(-[a-z]*r[a-z]*f?|-[a-z]*f[a-z]*r?)\s+(\/|~|\*|\.\.|\$HOME)(\s|$)/i,
  /\bmkfs(\.\w+)?\b/i,
  /\bdd\s+if=/i,
  /:\(\)\s*\{.*\};\s*:/,
  /\b(shutdown|reboot|halt|poweroff)\b/i,
  /\bformat\s+[a-z]:/i,
  /\b(del|erase)\s+\/[a-z]*\s*.*[a-z]:\\/i,
  /\b(rd|rmdir)\s+\/s\s+\/q\s+[a-z]:\\/i,
  /\b(curl|wget|iwr|Invoke-WebRequest)\b[^|\n]*\|\s*(sh|bash|zsh|iex|powershell|pwsh)\b/i,
  /\bchmod\s+(-R\s+)?[0-7]*777\s+\/(\s|$)/i,
  /\breg(\.exe)?\s+(delete|add)\b/i,
  /\bnet\s+user\b/i,
];

// ---------------------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------------------


/** Cleans a path the user pasted: quotes, file:// URLs, ~, trailing sentence punctuation. */
export function normalizePathInput(input: string): string {
  let p = String(input ?? "").trim();
  p = p.replace(/^["'`]+|["'`]+$/g, "").trim();
  if (/^file:\/\//i.test(p)) {
    try {
      const u = new URL(p);
      p = decodeURIComponent(u.pathname);
      if (/^\/[A-Za-z]:[\\/]/.test(p)) p = p.slice(1); // file:///C:/x -> C:/x
      if (u.hostname && u.hostname !== "localhost") p = "\\\\" + u.hostname + p.replace(/\//g, "\\"); // UNC share
    } catch {
      // leave as is
    }
  }
  if (p === "~" || p.startsWith("~/") || p.startsWith("~\\")) p = path.join(os.homedir(), p.slice(1));
  p = p.replace(/[.,;:!?]+$/g, ""); // a path never ends with sentence punctuation
  return p.trim();
}

const toPosix = (p: string) => p.split(path.sep).join("/");
const PRIVATE_APP_PATH = /^(local-engine|\.studio-data)(\/|$)/i;
const sha1 = (data: string | Buffer) => crypto.createHash("sha1").update(data).digest("hex");

function isInside(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel === "" || (!rel.startsWith(".." + path.sep) && rel !== ".." && !path.isAbsolute(rel));
}

function atomicWrite(file: string, data: string | Buffer): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function hasNullByte(buf: Buffer): boolean {
  const n = Math.min(buf.length, 4096);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

function extOf(file: string): string {
  const i = file.lastIndexOf(".");
  return i < 0 ? "" : file.slice(i + 1).toLowerCase();
}

export function sensitiveReason(relPath: string): string | null {
  const segs = relPath.split("/").filter(Boolean);
  for (const s of segs) {
    if (SENSITIVE_DIRS.has(s.toLowerCase())) return `"${s}" holds repository internals or credentials`;
  }
  const base = (segs[segs.length - 1] || "").toLowerCase();
  if (/^\.env(\..+)?$/.test(base) && !/\.(example|sample|template|dist)$/.test(base)) {
    return "environment files can contain API keys and secrets";
  }
  if (/\.(pem|key|p12|pfx|keystore|jks|ppk)$/.test(base)) return "key / certificate files are secret";
  if (/^id_(rsa|dsa|ecdsa|ed25519)$/.test(base)) return "SSH private keys are secret";
  if (["credentials.json", "secrets.json", ".npmrc", ".netrc", ".pypirc", "service-account.json"].includes(base)) {
    return "this file usually contains credentials";
  }
  return null;
}

function writeProtectedReason(relPath: string): string | null {
  const s = sensitiveReason(relPath);
  if (s) return s;
  if (relPath.split("/").some((seg) => seg === "node_modules")) return "node_modules is managed by the package manager";
  return null;
}

export function globToRegExp(glob: string): RegExp {
  let re = "";
  let i = 0;
  while (i < glob.length) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 3;
        } else {
          re += ".*";
          i += 2;
        }
      } else {
        re += "[^/]*";
        i += 1;
      }
    } else if (c === "?") {
      re += "[^/]";
      i += 1;
    } else if (c === "{") {
      const end = glob.indexOf("}", i);
      if (end > i) {
        re += "(?:" + glob.slice(i + 1, end).split(",").map((p) => p.replace(/[.+^$()|[\]\\]/g, "\\$&")).join("|") + ")";
        i = end + 1;
      } else {
        re += "\\{";
        i += 1;
      }
    } else {
      re += c.replace(/[.+^$()|[\]\\]/g, "\\$&");
      i += 1;
    }
  }
  return new RegExp("^" + re + "$", "i");
}

function detectEol(text: string): "\r\n" | "\n" {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

function toEol(text: string, eol: "\r\n" | "\n"): string {
  const norm = text.replace(/\r\n/g, "\n");
  return eol === "\r\n" ? norm.replace(/\n/g, "\r\n") : norm;
}

/** Compact unified-style diff: trims the common prefix/suffix and shows the changed block with context. */
export function makeDiff(oldText: string, newText: string, label: string, context = 3): { diff: string; added: number; removed: number } {
  const a = oldText.replace(/\r\n/g, "\n").split("\n");
  const b = newText.replace(/\r\n/g, "\n").split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }
  const removedLines = a.slice(start, endA + 1);
  const addedLines = b.slice(start, endB + 1);
  if (removedLines.length === 0 && addedLines.length === 0) return { diff: "(no changes)", added: 0, removed: 0 };

  const ctxBefore = a.slice(Math.max(0, start - context), start);
  const ctxAfter = a.slice(endA + 1, endA + 1 + context);
  const MAX_SHOWN = 400;
  const fmt = (lines: string[], sign: string) => {
    const shown = lines.slice(0, MAX_SHOWN).map((l) => `${sign}${l}`);
    if (lines.length > MAX_SHOWN) shown.push(`${sign}... (${lines.length - MAX_SHOWN} more lines)`);
    return shown;
  };
  const header = `--- ${label}\n+++ ${label}\n@@ line ${start + 1} @@`;
  const body = [
    ...ctxBefore.map((l) => ` ${l}`),
    ...fmt(removedLines, "-"),
    ...fmt(addedLines, "+"),
    ...ctxAfter.map((l) => ` ${l}`),
  ];
  return { diff: `${header}\n${body.join("\n")}`, added: addedLines.length, removed: removedLines.length };
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|ENCRYPTION)/i.test(k)) continue;
    env[k] = v;
  }
  env.NO_COLOR = "1";
  env.FORCE_COLOR = "0";
  env.CI = env.CI || "1";
  return env;
}

function killTree(child: ReturnType<typeof spawn>): void {
  if (!child.pid) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    } else {
      process.kill(-child.pid, "SIGKILL");
    }
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      // already gone
    }
  }
}

function clipOutput(text: string, max = 20000): string {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.4);
  const tail = max - head;
  return `${text.slice(0, head)}\n...[${text.length - max} characters omitted]...\n${text.slice(-tail)}`;
}

export function runShell(
  command: string,
  cwd: string,
  timeoutMs: number
): Promise<{ exitCode: number | null; output: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    let output = "";
    let timedOut = false;
    let settled = false;
    const child = spawn(command, {
      cwd,
      shell: true,
      env: cleanEnv(),
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const onData = (d: Buffer) => {
      if (output.length < 400_000) output += d.toString("utf8");
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ exitCode: code, output: clipOutput(output), timedOut });
    };
    child.on("error", (e) => {
      output += `\n[failed to start: ${e.message}]`;
      finish(null);
    });
    child.on("close", (code) => finish(code));
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Native folder picker (the server runs on the user's own PC, so it can show an OS dialog)
// ---------------------------------------------------------------------------------------------------------------------

function runPickerProcess(cmd: string, args: string[]): Promise<{ code: number | null; stdout: string; missing: boolean }> {
  return new Promise((resolve) => {
    let stdout = "";
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(cmd, args, { windowsHide: false, stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return resolve({ code: null, stdout: "", missing: true });
    }
    const timer = setTimeout(() => killTree(child), 5 * 60 * 1000);
    child.stdout?.on("data", (d) => (stdout += d.toString("utf8")));
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ code: null, stdout: "", missing: true });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, missing: false });
    });
  });
}

/** Returns the chosen folder, or null if the user cancelled. Throws if no native dialog is available. */
export async function pickFolderNative(dialogTitle?: string): Promise<string | null> {
  // The title is placed inside shell/AppleScript strings, so keep only harmless characters.
  const safeTitle = (dialogTitle || "").replace(/[^A-Za-z0-9 .,()\/+&-]/g, "").trim().slice(0, 90);
  const title = safeTitle || "Select a folder for the AI to work in";
  if (process.platform === "win32") {
    const script =
      "Add-Type -AssemblyName System.Windows.Forms; " +
      "$f = New-Object System.Windows.Forms.FolderBrowserDialog; " +
      `$f.Description = '${title}'; $f.ShowNewFolderButton = $true; ` +
      "if ($f.ShowDialog() -eq 'OK') { [Console]::Out.Write($f.SelectedPath) }";
    const r = await runPickerProcess("powershell", ["-NoProfile", "-STA", "-Command", script]);
    if (r.missing) throw new WorkspaceError("Windows folder dialog is unavailable. Paste the folder path instead.", 501);
    return r.stdout.trim() || null;
  }
  if (process.platform === "darwin") {
    const r = await runPickerProcess("osascript", ["-e", `POSIX path of (choose folder with prompt "${title}")`]);
    if (r.missing) throw new WorkspaceError("macOS folder dialog is unavailable. Paste the folder path instead.", 501);
    return r.stdout.trim().replace(/\/$/, "") || null;
  }
  const z = await runPickerProcess("zenity", ["--file-selection", "--directory", `--title=${title}`]);
  if (!z.missing) return z.stdout.trim() || null;
  const k = await runPickerProcess("kdialog", ["--getexistingdirectory", os.homedir()]);
  if (!k.missing) return k.stdout.trim() || null;
  throw new WorkspaceError("No folder dialog found (install zenity or kdialog) or no display is available. Paste the folder path instead.", 501);
}

// ---------------------------------------------------------------------------------------------------------------------
// Manager
// ---------------------------------------------------------------------------------------------------------------------

export interface WorkspaceManagerOptions {
  /** Where the registry, checkpoints and uploaded copies are stored (e.g. <cwd>/local-engine). */
  dataDir: string;
  /** Optional: the app's own folder, exposed as a read-only "app" workspace so the AI can read the software's code. */
  appRoot?: string | null;
}

export function createWorkspaceManager(options: WorkspaceManagerOptions) {
  const dataDir = path.resolve(options.dataDir);
  const registryFile = path.join(dataDir, "workspaces.json");
  const pending = new Map<string, PendingAction>();

  // ---- registry ----------------------------------------------------------------------------------------------------

  function loadRegistry(): WorkspaceRecord[] {
    try {
      const raw = JSON.parse(fs.readFileSync(registryFile, "utf8"));
      return Array.isArray(raw?.workspaces) ? raw.workspaces.filter((w: any) => w?.id && w?.rootPath) : [];
    } catch {
      return [];
    }
  }

  function saveRegistry(list: WorkspaceRecord[]): void {
    atomicWrite(registryFile, JSON.stringify({ workspaces: list }, null, 2));
  }

  function appWorkspace(): WorkspaceRecord | null {
    if (!options.appRoot) return null;
    try {
      if (!fs.statSync(options.appRoot).isDirectory()) return null;
      return {
        id: "app",
        name: "This software (Script Automation Studio)",
        rootPath: fs.realpathSync(options.appRoot),
        kind: "app",
        readOnly: true,
        allowCommands: false,
        createdAt: 0,
      };
    } catch {
      return null;
    }
  }

  function list(): WorkspaceRecord[] {
    const app = appWorkspace();
    const user = loadRegistry().map((w) => ({ ...w, exists: fs.existsSync(w.rootPath) }));
    return app ? [app, ...user] : user;
  }

  function get(id: string): WorkspaceRecord {
    const ws = list().find((w) => w.id === id);
    if (!ws) throw new WorkspaceError("Workspace not found. Link the folder again.", 404);
    if (!fs.existsSync(ws.rootPath)) throw new WorkspaceError(`The folder no longer exists: ${ws.rootPath}`, 410);
    return ws;
  }

  function validateRoot(input: string): string {
    if (typeof input !== "string" || !input.trim()) throw new WorkspaceError("Please provide a folder path.");
    let p = input.trim().replace(/^["']|["']$/g, "");
    if (p === "~" || p.startsWith("~/") || p.startsWith("~\\")) p = path.join(os.homedir(), p.slice(1));
    if (p.includes("\0")) throw new WorkspaceError("Invalid path.");
    if (!path.isAbsolute(p)) throw new WorkspaceError("Please enter the full folder path (for example C:\\Projects\\my-app or /home/me/my-app).");
    const resolved = path.resolve(p);
    let st: fs.Stats;
    try {
      st = fs.statSync(resolved);
    } catch {
      throw new WorkspaceError(`Folder not found: ${resolved}`, 404);
    }
    if (!st.isDirectory()) throw new WorkspaceError("That path is a file. Please choose a folder.");
    const real = fs.realpathSync(resolved);
    const parsed = path.parse(real);
    if (parsed.root === real) throw new WorkspaceError("Linking a whole drive is not allowed. Choose a project folder.", 403);
    const norm = (s: string) => (process.platform === "win32" ? s.toLowerCase() : s);
    const home = fs.realpathSync(os.homedir());
    if (norm(real) === norm(home)) throw new WorkspaceError("Linking your whole home folder is not allowed. Choose a project folder inside it.", 403);
    if (process.platform === "win32") {
      const lower = real.toLowerCase();
      if (/^[a-z]:\\(windows|program files|program files \(x86\)|programdata)(\\|$)/.test(lower)) {
        throw new WorkspaceError("System folders cannot be linked.", 403);
      }
      if (/^[a-z]:\\users$/.test(lower)) throw new WorkspaceError("Choose a project folder, not the Users folder.", 403);
    } else {
      for (const sys of SYSTEM_DIRS_POSIX) {
        if (real === sys || real.startsWith(sys + "/")) throw new WorkspaceError("System folders cannot be linked.", 403);
      }
      if (real === "/Users" || real === "/home" || real === "/var" || real === "/opt" || real === "/root") {
        throw new WorkspaceError("Choose a specific project folder.", 403);
      }
    }
    return real;
  }

  function link(inputPath: string, name?: string): WorkspaceRecord {
    const root = validateRoot(inputPath);
    const reg = loadRegistry();
    const existing = reg.find((w) => (process.platform === "win32" ? w.rootPath.toLowerCase() === root.toLowerCase() : w.rootPath === root));
    if (existing) return existing;
    const rec: WorkspaceRecord = {
      id: "ws_" + crypto.randomBytes(5).toString("hex"),
      name: (name || path.basename(root) || "Folder").slice(0, 80),
      rootPath: root,
      kind: "linked",
      readOnly: false,
      allowCommands: false,
      createdAt: Date.now(),
    };
    reg.push(rec);
    saveRegistry(reg);
    return rec;
  }

  function updateSettings(id: string, patch: { name?: string; readOnly?: boolean; allowCommands?: boolean }): WorkspaceRecord {
    if (id === "app") throw new WorkspaceError("The built-in software workspace is always read-only.", 403);
    const reg = loadRegistry();
    const rec = reg.find((w) => w.id === id);
    if (!rec) throw new WorkspaceError("Workspace not found.", 404);
    if (typeof patch.name === "string" && patch.name.trim()) rec.name = patch.name.trim().slice(0, 80);
    if (typeof patch.readOnly === "boolean") rec.readOnly = patch.readOnly;
    if (typeof patch.allowCommands === "boolean") rec.allowCommands = patch.allowCommands;
    saveRegistry(reg);
    return rec;
  }

  function unlink(id: string, deleteFiles = false): void {
    if (id === "app") throw new WorkspaceError("The built-in software workspace cannot be removed.", 403);
    const reg = loadRegistry();
    const rec = reg.find((w) => w.id === id);
    if (!rec) return;
    saveRegistry(reg.filter((w) => w.id !== id));
    for (const [aid, p] of pending) if (p.wsId === id) pending.delete(aid);
    if (rec.kind === "uploaded" && deleteFiles) {
      const uploads = path.join(dataDir, "uploads");
      if (isInside(uploads, rec.rootPath) && rec.rootPath !== uploads) {
        fs.rmSync(rec.rootPath, { recursive: true, force: true });
      }
    }
  }

  // ---- path safety -------------------------------------------------------------------------------------------------

  function resolveSafe(ws: WorkspaceRecord, input: unknown): { abs: string; rel: string } {
    if (typeof input !== "string") throw new WorkspaceError("path must be a string.");
    if (input.includes("\0")) throw new WorkspaceError("Invalid path.");
    const root = ws.rootPath;
    const trimmed = input.trim() || ".";
    const abs = path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(root, trimmed);
    if (!isInside(root, abs)) {
      throw new WorkspaceError(`Path is outside the linked folder and was refused: ${input}`, 403);
    }
    // Symlink escape: the deepest existing ancestor must still resolve inside the root.
    let probe = abs;
    while (!fs.existsSync(probe)) {
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
    let realProbe: string;
    try {
      realProbe = fs.realpathSync(probe);
    } catch {
      throw new WorkspaceError("Could not resolve path.", 400);
    }
    if (!isInside(fs.realpathSync(root), realProbe)) {
      throw new WorkspaceError(`Path escapes the linked folder through a symlink and was refused: ${input}`, 403);
    }
    const rel = toPosix(path.relative(root, abs)) || ".";
    // The software's own folder also holds the user's private data (saved chats, workspace list, uploaded copies).
    if (ws.kind === "app" && PRIVATE_APP_PATH.test(rel)) {
      throw new WorkspaceError("local-engine/ and .studio-data/ hold your private data (chats, keys, models) and are not readable by the AI.", 403);
    }
    return { abs, rel };
  }

  // ---- read tools --------------------------------------------------------------------------------------------------

  function listDir(wsId: string, relPath = ".", depth = 1) {
    const ws = get(wsId);
    const { abs, rel } = resolveSafe(ws, relPath);
    let st: fs.Stats;
    try {
      st = fs.statSync(abs);
    } catch {
      throw new WorkspaceError(`Not found: ${rel}`, 404);
    }
    if (!st.isDirectory()) throw new WorkspaceError(`${rel} is a file, not a folder. Use read_file.`);
    const maxDepth = Math.max(1, Math.min(4, Math.floor(depth) || 1));
    const lines: string[] = [];
    let count = 0;
    let truncated = false;
    const MAX = 300;
    const walk = (dir: string, d: number, indent: string) => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        lines.push(`${indent}(unreadable)`);
        return;
      }
      entries.sort((x, y) => Number(y.isDirectory()) - Number(x.isDirectory()) || x.name.localeCompare(y.name));
      for (const e of entries) {
        if (ws.kind === "app" && PRIVATE_APP_PATH.test(toPosix(path.relative(ws.rootPath, path.join(dir, e.name))))) continue;
        if (count >= MAX) {
          truncated = true;
          return;
        }
        count++;
        if (e.isSymbolicLink()) {
          lines.push(`${indent}${e.name} (symlink, not followed)`);
        } else if (e.isDirectory()) {
          if (IGNORED_DIRS.has(e.name)) {
            lines.push(`${indent}${e.name}/ (ignored)`);
          } else {
            lines.push(`${indent}${e.name}/`);
            if (d < maxDepth) walk(path.join(dir, e.name), d + 1, indent + "  ");
          }
        } else {
          let size = "";
          try {
            const s = fs.statSync(path.join(dir, e.name)).size;
            size = s < 1024 ? `${s} B` : s < 1048576 ? `${(s / 1024).toFixed(1)} KB` : `${(s / 1048576).toFixed(1)} MB`;
          } catch {
            // ignore
          }
          lines.push(`${indent}${e.name}${size ? `  (${size})` : ""}`);
        }
      }
    };
    walk(abs, 1, "");
    if (truncated) lines.push(`... more entries not shown (list a subfolder to see them)`);
    return { path: rel, text: lines.length ? lines.join("\n") : "(empty folder)", truncated };
  }

  /** Structured one-level listing for the UI file tree. */
  function listEntries(wsId: string, relPath = ".") {
    const ws = get(wsId);
    const { abs, rel } = resolveSafe(ws, relPath);
    let st: fs.Stats;
    try {
      st = fs.statSync(abs);
    } catch {
      throw new WorkspaceError(`Not found: ${rel}`, 404);
    }
    if (!st.isDirectory()) throw new WorkspaceError(`${rel} is a file, not a folder.`);
    const out: Array<{ name: string; path: string; type: "dir" | "file" | "symlink"; ignored: boolean; size?: number }> = [];
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      const childRel = toPosix(path.relative(ws.rootPath, path.join(abs, e.name)));
      if (ws.kind === "app" && PRIVATE_APP_PATH.test(childRel)) continue;
      if (e.isSymbolicLink()) out.push({ name: e.name, path: childRel, type: "symlink", ignored: true });
      else if (e.isDirectory()) out.push({ name: e.name, path: childRel, type: "dir", ignored: IGNORED_DIRS.has(e.name) });
      else {
        let size: number | undefined;
        try {
          size = fs.statSync(path.join(abs, e.name)).size;
        } catch {
          // ignore
        }
        out.push({ name: e.name, path: childRel, type: "file", ignored: false, size });
      }
    }
    out.sort((a, b) => Number(b.type === "dir") - Number(a.type === "dir") || a.name.localeCompare(b.name));
    return { path: rel, entries: out.slice(0, 500), truncated: out.length > 500 };
  }

  function readFile(
    wsId: string,
    relPath: string,
    opts: { startLine?: number; endLine?: number; maxChars?: number; maxLines?: number } = {}
  ) {
    const ws = get(wsId);
    const { abs, rel } = resolveSafe(ws, relPath);
    const reason = sensitiveReason(rel);
    if (reason) throw new WorkspaceError(`Reading ${rel} is blocked: ${reason}.`, 403);
    let st: fs.Stats;
    try {
      st = fs.statSync(abs);
    } catch {
      throw new WorkspaceError(`File not found: ${rel}`, 404);
    }
    if (st.isDirectory()) throw new WorkspaceError(`${rel} is a folder. Use list_dir.`);
    if (st.size > MAX_READ_BYTES) throw new WorkspaceError(`${rel} is too large to read (${(st.size / 1048576).toFixed(1)} MB). Use search to find the part you need.`);
    if (BINARY_EXT.has(extOf(rel))) throw new WorkspaceError(`${rel} is a binary file (${extOf(rel)}) and cannot be read as text.`);
    const buf = fs.readFileSync(abs);
    if (hasNullByte(buf)) throw new WorkspaceError(`${rel} looks like a binary file and cannot be read as text.`);
    const text = buf.toString("utf8");
    const lines = text.split(/\r?\n/);
    const total = lines.length;
    const maxLines = Math.max(1, opts.maxLines ?? 500);
    const maxChars = Math.max(500, opts.maxChars ?? 24000);
    const start = Math.min(Math.max(1, Math.floor(opts.startLine || 1)), Math.max(1, total));
    let end = Math.min(total, opts.endLine ? Math.floor(opts.endLine) : start + maxLines - 1);
    if (end < start) end = start;
    let chars = 0;
    let cut = end;
    for (let i = start - 1; i < end; i++) {
      chars += lines[i].length + 1;
      if (chars > maxChars && i >= start) {
        cut = i; // exclusive of this line
        break;
      }
    }
    end = Math.max(start, cut === end ? end : cut);
    const content = lines.slice(start - 1, end).join("\n");
    const truncated = end < total;
    const header = `[${rel} | lines ${start}-${end} of ${total}${truncated ? ` | more available: call read_file with start_line=${end + 1}` : ""}]`;
    return { path: rel, content, header, startLine: start, endLine: end, totalLines: total, truncated, text: `${header}\n${content}` };
  }

  /** Bytes of a workspace file for the live preview (images, css, js, html...). Same safety rules as read_file. */
  function readRaw(wsId: string, relPath: string): { data: Buffer; mime: string; rel: string } {
    const ws = get(wsId);
    const { abs, rel } = resolveSafe(ws, relPath);
    const reason = sensitiveReason(rel);
    if (reason) throw new WorkspaceError(`Blocked: ${reason}.`, 403);
    let st: fs.Stats;
    try {
      st = fs.statSync(abs);
    } catch {
      throw new WorkspaceError(`File not found: ${rel}`, 404);
    }
    if (!st.isFile()) throw new WorkspaceError(`${rel} is not a file.`, 400);
    if (st.size > MAX_RAW_BYTES) throw new WorkspaceError(`${rel} is too large to preview.`, 413);
    return { data: fs.readFileSync(abs), mime: MIME_TYPES[extOf(rel)] || "application/octet-stream", rel };
  }

  // ---- pasted paths ------------------------------------------------------------------------------------------------

  /**
   * Looks at a path the user pasted into the message box. With `shorten`, trailing words are dropped until a path that
   * exists is found, so "C:\\My Projects\\app please fix the bug" still resolves to the folder.
   */
  function inspectPath(input: string, shorten = false) {
    const first = normalizePathInput(input);
    const candidates: string[] = [];
    if (first) candidates.push(first);
    if (shorten) {
      let cur = first;
      for (let i = 0; i < 12; i++) {
        const idx = Math.max(cur.lastIndexOf(" "), cur.lastIndexOf("\t"));
        if (idx <= 2) break;
        cur = cur.slice(0, idx).replace(/[,;:]+$/, "");
        if (cur) candidates.push(cur);
      }
    }
    for (const cand of candidates) {
      if (!path.isAbsolute(cand) || cand.includes("\0")) continue;
      let st: fs.Stats;
      try {
        st = fs.statSync(cand);
      } catch {
        continue;
      }
      const abs = path.resolve(cand);
      let real = abs;
      try {
        real = fs.realpathSync(abs);
      } catch {
        // keep abs
      }
      const kind: "dir" | "file" = st.isDirectory() ? "dir" : "file";
      const folder = kind === "dir" ? real : path.dirname(real);
      let blocked: string | null = null;
      try {
        validateRoot(folder);
      } catch (e: any) {
        blocked = e?.message || "This folder cannot be linked.";
      }
      // already inside a linked folder? then no new link is needed
      let insideId: string | null = null;
      let insideRel: string | null = null;
      for (const w of loadRegistry()) {
        if (isInside(w.rootPath, real)) {
          insideId = w.id;
          insideRel = toPosix(path.relative(w.rootPath, real)) || ".";
          break;
        }
      }
      return {
        exists: true as const,
        matched: cand,
        kind,
        name: path.basename(real) || real,
        folder,
        file: kind === "file" ? path.basename(real) : null,
        blocked,
        insideId,
        insideRel,
      };
    }
    return { exists: false as const, matched: first, kind: "none" as const, name: "", folder: "", file: null, blocked: null as string | null, insideId: null as string | null, insideRel: null as string | null };
  }

  // ---- "@" file mentions -------------------------------------------------------------------------------------------

  function quickFind(wsId: string, query: string, limit = 12) {
    const ws = get(wsId);
    const q = String(query || "").toLowerCase().trim();
    if (!q) {
      return listEntries(wsId, ".").entries.filter((e) => !e.ignored).slice(0, limit).map((e) => ({ path: e.path, type: e.type as "dir" | "file" | "symlink" }));
    }
    const subseq = (hay: string) => {
      let i = 0;
      for (const ch of hay) if (ch === q[i]) i++;
      return i === q.length;
    };
    const scored: Array<{ path: string; type: "dir" | "file"; score: number }> = [];
    const dirSeen = new Set<string>();
    const deadline = Date.now() + 1500;
    for (const f of walkFiles(ws.rootPath, ws.rootPath, ws, deadline)) {
      if (sensitiveReason(f.rel)) continue;
      const lower = f.rel.toLowerCase();
      const base = lower.split("/").pop() || "";
      let score = 0;
      if (base === q) score = 6;
      else if (base.startsWith(q)) score = 4;
      else if (base.includes(q)) score = 3;
      else if (lower.includes(q)) score = 2;
      else if (q.length >= 3 && subseq(base)) score = 1;
      if (score) scored.push({ path: f.rel, type: "file", score: score - f.rel.length / 1000 });
      // folders whose own name matches
      const segs = f.rel.split("/");
      for (let i = 1; i < segs.length; i++) {
        const dir = segs.slice(0, i).join("/");
        if (dirSeen.has(dir)) continue;
        dirSeen.add(dir);
        const dname = segs[i - 1].toLowerCase();
        if (dname.includes(q)) scored.push({ path: dir, type: "dir", score: (dname.startsWith(q) ? 4 : 2.5) - dir.length / 1000 });
      }
      if (scored.length > 600) break;
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(({ path: p, type }) => ({ path: p, type }));
  }

  /** Current git branch (read from .git/HEAD; no git binary needed). */
  function gitBranch(wsId: string): string | null {
    const ws = get(wsId);
    try {
      const head = fs.readFileSync(path.join(ws.rootPath, ".git", "HEAD"), "utf8").trim();
      const m = /^ref:\s*refs\/heads\/(.+)$/.exec(head);
      if (m) return m[1];
      return /^[0-9a-f]{7,40}$/i.test(head) ? `detached ${head.slice(0, 7)}` : null;
    } catch {
      return null;
    }
  }

  function* walkFiles(root: string, start: string, ws: WorkspaceRecord, deadline: number): Generator<{ abs: string; rel: string }> {
    const stack = [start];
    let visited = 0;
    while (stack.length) {
      const dir = stack.pop()!;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      entries.sort((a, b) => a.name.localeCompare(b.name));
      const dirs: string[] = [];
      for (const e of entries) {
        if (e.isSymbolicLink()) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (ws.kind === "app" && PRIVATE_APP_PATH.test(toPosix(path.relative(ws.rootPath, full)))) continue;
          if (!IGNORED_DIRS.has(e.name) && !SENSITIVE_DIRS.has(e.name)) dirs.push(full);
        } else if (e.isFile()) {
          if (++visited > 8000 || Date.now() > deadline) return;
          yield { abs: full, rel: toPosix(path.relative(ws.rootPath, full)) };
        }
      }
      for (let i = dirs.length - 1; i >= 0; i--) stack.push(dirs[i]);
    }
  }

  function search(
    wsId: string,
    opts: { query: string; path?: string; glob?: string; regex?: boolean; ignoreCase?: boolean; maxResults?: number }
  ) {
    const ws = get(wsId);
    if (typeof opts.query !== "string" || !opts.query) throw new WorkspaceError("search needs a non-empty query.");
    const { abs } = resolveSafe(ws, opts.path || ".");
    const flags = opts.ignoreCase === false ? "" : "i";
    let re: RegExp;
    try {
      re = new RegExp(opts.regex ? opts.query : opts.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags);
    } catch (e: any) {
      throw new WorkspaceError(`Invalid regular expression: ${e?.message || opts.query}`);
    }
    const globRe = opts.glob ? globToRegExp(opts.glob) : null;
    const max = Math.max(1, Math.min(200, opts.maxResults ?? 60));
    const matches: string[] = [];
    let scanned = 0;
    let truncated = false;
    const deadline = Date.now() + 5000;
    for (const f of walkFiles(ws.rootPath, abs, ws, deadline)) {
      if (globRe) {
        const base = f.rel.split("/").pop() || "";
        if (!(globRe.test(f.rel) || (!opts.glob!.includes("/") && globRe.test(base)))) continue;
      }
      if (BINARY_EXT.has(extOf(f.rel)) || sensitiveReason(f.rel)) continue;
      let buf: Buffer;
      try {
        if (fs.statSync(f.abs).size > 1024 * 1024) continue;
        buf = fs.readFileSync(f.abs);
      } catch {
        continue;
      }
      if (hasNullByte(buf)) continue;
      scanned++;
      const lines = buf.toString("utf8").split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.length > 2000) continue;
        if (re.test(line)) {
          matches.push(`${f.rel}:${i + 1}: ${line.trim().slice(0, 200)}`);
          if (matches.length >= max) {
            truncated = true;
            break;
          }
        }
      }
      if (truncated) break;
    }
    const text = matches.length
      ? matches.join("\n") + (truncated ? `\n... stopped after ${max} matches; narrow the query or path` : "")
      : `No matches for "${opts.query}" (searched ${scanned} files).`;
    return { matches, scanned, truncated, text };
  }

  function findFiles(wsId: string, pattern: string, startPath = ".") {
    const ws = get(wsId);
    if (typeof pattern !== "string" || !pattern.trim()) throw new WorkspaceError("find_files needs a pattern like **/*.ts or part of a name.");
    const { abs } = resolveSafe(ws, startPath);
    const hasWild = /[*?{]/.test(pattern);
    const re = hasWild ? globToRegExp(pattern) : null;
    const needle = pattern.toLowerCase();
    const out: string[] = [];
    const deadline = Date.now() + 4000;
    for (const f of walkFiles(ws.rootPath, abs, ws, deadline)) {
      const base = f.rel.split("/").pop() || "";
      const ok = re ? re.test(f.rel) || (!pattern.includes("/") && re.test(base)) : f.rel.toLowerCase().includes(needle);
      if (ok) {
        out.push(f.rel);
        if (out.length >= 200) break;
      }
    }
    return { files: out, text: out.length ? out.join("\n") : `No files match "${pattern}".`, truncated: out.length >= 200 };
  }

  function projectMap(wsId: string, maxChars = 6000): string {
    const ws = get(wsId);
    const parts: string[] = [];
    const tree = listDir(wsId, ".", 2);
    parts.push(`Folder tree (depth 2):\n${tree.text.split("\n").slice(0, 90).join("\n")}`);
    const tryRead = (name: string, cap: number): string | null => {
      try {
        const abs = path.join(ws.rootPath, name);
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile() || sensitiveReason(name)) return null;
        return fs.readFileSync(abs, "utf8").slice(0, cap);
      } catch {
        return null;
      }
    };
    for (const n of ["AGENTS.md", "CLAUDE.md", ".claude/CLAUDE.md"]) {
      const t = tryRead(n, 3000);
      if (t) parts.push(`Project instructions from ${n} (follow them):\n${t}`);
    }
    const pkg = tryRead("package.json", 20000);
    if (pkg) {
      try {
        const j = JSON.parse(pkg);
        const scripts = j.scripts ? Object.keys(j.scripts).slice(0, 20).join(", ") : "";
        const deps = Object.keys({ ...(j.dependencies || {}), ...(j.devDependencies || {}) }).slice(0, 25).join(", ");
        parts.push(`package.json: name=${j.name || "?"}; scripts: ${scripts}; deps: ${deps}`);
      } catch {
        // ignore malformed package.json
      }
    }
    for (const n of ["README.md", "readme.md", "README.txt"]) {
      const t = tryRead(n, 1200);
      if (t) {
        parts.push(`${n} (start):\n${t}`);
        break;
      }
    }
    for (const n of ["pyproject.toml", "requirements.txt", "Cargo.toml", "go.mod", "pom.xml"]) {
      const t = tryRead(n, 500);
      if (t) parts.push(`${n}:\n${t}`);
    }
    const joined = parts.join("\n\n");
    return joined.length > maxChars ? joined.slice(0, maxChars) + "\n...[map truncated]" : joined;
  }

  // ---- change proposals / approval ---------------------------------------------------------------------------------

  function prunePending() {
    const now = Date.now();
    for (const [id, p] of pending) if (now - p.createdAt > PENDING_TTL_MS) pending.delete(id);
    while (pending.size > MAX_PENDING) pending.delete(pending.keys().next().value as string);
  }

  function readTextForEdit(abs: string, rel: string): string {
    let st: fs.Stats;
    try {
      st = fs.statSync(abs);
    } catch {
      throw new WorkspaceError(`File not found: ${rel}. Use write_file to create it.`, 404);
    }
    if (!st.isFile()) throw new WorkspaceError(`${rel} is not a file.`);
    if (st.size > MAX_READ_BYTES) throw new WorkspaceError(`${rel} is too large to edit.`);
    const buf = fs.readFileSync(abs);
    if (BINARY_EXT.has(extOf(rel)) || hasNullByte(buf)) throw new WorkspaceError(`${rel} is a binary file and cannot be edited as text.`);
    return buf.toString("utf8");
  }

  function applyEdits(original: string, rel: string, edits: Array<{ old: string; new: string }>, replaceAll: boolean): string {
    if (!Array.isArray(edits) || edits.length === 0) throw new WorkspaceError("edit_file needs at least one SEARCH/REPLACE edit.");
    const eol = detectEol(original);
    let text = original;
    edits.forEach((ed, i) => {
      if (typeof ed?.old !== "string" || typeof ed?.new !== "string") throw new WorkspaceError(`Edit #${i + 1} is malformed.`);
      if (!ed.old.trim()) throw new WorkspaceError(`Edit #${i + 1}: the SEARCH text is empty. To create or overwrite a file use write_file.`);
      const needle = toEol(ed.old, eol);
      const repl = toEol(ed.new, eol);
      const count = text.split(needle).length - 1;
      if (count === 0) {
        const firstLine = ed.old.split(/\r?\n/).find((l) => l.trim()) || "";
        const hint = firstLine && text.includes(firstLine.trim())
          ? ` The first line does exist in the file, so the rest differs (whitespace/indentation?). Re-read the file and copy the text exactly.`
          : ` Re-read ${rel} with read_file and copy the exact text.`;
        throw new WorkspaceError(`Edit #${i + 1}: the SEARCH text was not found in ${rel}.${hint}`);
      }
      if (count > 1 && !replaceAll) {
        throw new WorkspaceError(`Edit #${i + 1}: the SEARCH text matches ${count} places in ${rel}. Include more surrounding lines to make it unique, or use replace_all.`);
      }
      text = replaceAll ? text.split(needle).join(repl) : text.replace(needle, () => repl);
    });
    return text;
  }

  function proposeChange(wsId: string, req: ChangeRequest): ChangePreview {
    const ws = get(wsId);
    if (ws.readOnly || ws.kind === "app") throw new WorkspaceError("This folder is read-only, so the AI cannot change it. Turn off 'Read-only' in the folder settings to allow edits.", 403);
    prunePending();
    const id = "act_" + crypto.randomBytes(6).toString("hex");
    const warnings: string[] = [];
    let preview: Omit<ChangePreview, "actionId" | "tool">;

    switch (req.tool) {
      case "write_file": {
        const { abs, rel } = resolveSafe(ws, req.path);
        const prot = writeProtectedReason(rel);
        if (prot) throw new WorkspaceError(`Writing ${rel} is blocked: ${prot}.`, 403);
        if (typeof req.content !== "string") throw new WorkspaceError("write_file needs content.");
        if (req.content.length > MAX_WRITE_CHARS) throw new WorkspaceError("File content is too large (limit 2 MB).");
        if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) throw new WorkspaceError(`${rel} is a folder.`);
        if (BINARY_EXT.has(extOf(rel))) throw new WorkspaceError(`${rel} is a binary file type; the AI can only write text files.`);
        const exists = fs.existsSync(abs);
        if (exists) {
          const old = readTextForEdit(abs, rel);
          const d = makeDiff(old, toEol(req.content, detectEol(old)), rel);
          preview = { summary: `Overwrite ${rel}`, path: rel, diff: d.diff, added: d.added, removed: d.removed, risk: "medium", warnings };
          if (d.removed > 20 && d.removed > d.added * 2) warnings.push("This removes much more than it adds.");
        } else {
          const n = req.content.split("\n").length;
          preview = { summary: `Create ${rel} (${n} lines)`, path: rel, diff: makeDiff("", req.content, rel).diff, added: n, removed: 0, risk: "low", warnings };
        }
        break;
      }
      case "edit_file": {
        const { abs, rel } = resolveSafe(ws, req.path);
        const prot = writeProtectedReason(rel);
        if (prot) throw new WorkspaceError(`Editing ${rel} is blocked: ${prot}.`, 403);
        const original = readTextForEdit(abs, rel);
        const updated = applyEdits(original, rel, req.edits, Boolean(req.replaceAll));
        const d = makeDiff(original, updated, rel);
        preview = { summary: `Edit ${rel} (${req.edits.length} change${req.edits.length === 1 ? "" : "s"})`, path: rel, diff: d.diff, added: d.added, removed: d.removed, risk: "low", warnings };
        break;
      }
      case "delete_file": {
        const { abs, rel } = resolveSafe(ws, req.path);
        const prot = writeProtectedReason(rel);
        if (prot) throw new WorkspaceError(`Deleting ${rel} is blocked: ${prot}.`, 403);
        if (rel === ".") throw new WorkspaceError("Refusing to delete the folder root.", 403);
        let st: fs.Stats;
        try {
          st = fs.statSync(abs);
        } catch {
          throw new WorkspaceError(`Not found: ${rel}`, 404);
        }
        if (st.isDirectory()) {
          if (fs.readdirSync(abs).length > 0) throw new WorkspaceError(`${rel} is a non-empty folder. delete_file only removes files and empty folders.`);
        } else if (st.size > MAX_JOURNAL_FILE_BYTES) {
          warnings.push("This file is large, so the deletion cannot be undone.");
        }
        preview = { summary: `Delete ${rel}`, path: rel, risk: "medium", warnings };
        break;
      }
      case "move_file": {
        const a = resolveSafe(ws, req.from);
        const b = resolveSafe(ws, req.to);
        for (const r of [a.rel, b.rel]) {
          const prot = writeProtectedReason(r);
          if (prot) throw new WorkspaceError(`Moving ${r} is blocked: ${prot}.`, 403);
        }
        if (!fs.existsSync(a.abs)) throw new WorkspaceError(`Not found: ${a.rel}`, 404);
        if (fs.existsSync(b.abs)) throw new WorkspaceError(`${b.rel} already exists. Choose a different destination.`);
        if (a.rel === ".") throw new WorkspaceError("Refusing to move the folder root.", 403);
        preview = { summary: `Move ${a.rel} -> ${b.rel}`, path: a.rel, risk: "low", warnings };
        break;
      }
      case "make_dir": {
        const { rel } = resolveSafe(ws, req.path);
        const prot = writeProtectedReason(rel);
        if (prot) throw new WorkspaceError(`Creating ${rel} is blocked: ${prot}.`, 403);
        preview = { summary: `Create folder ${rel}`, path: rel, risk: "low", warnings };
        break;
      }
      case "run_command": {
        if (!ws.allowCommands) {
          throw new WorkspaceError("Running commands is turned off for this folder. Enable 'Allow commands' in the folder settings if you want the AI to run things like tests or builds.", 403);
        }
        const cmd = typeof req.command === "string" ? req.command.trim() : "";
        if (!cmd) throw new WorkspaceError("run_command needs a command.");
        if (cmd.length > 2000) throw new WorkspaceError("Command is too long.");
        for (const re of BLOCKED_COMMAND_PATTERNS) {
          if (re.test(cmd)) throw new WorkspaceError("This command looks destructive and was blocked for safety.", 403);
        }
        if (/\b(sudo|runas)\b/i.test(cmd)) warnings.push("Uses elevated privileges.");
        if (/\b(rm|del|rmdir|rd|Remove-Item)\b/i.test(cmd)) warnings.push("Deletes files; this cannot be undone.");
        if (/\b(npm|pnpm|yarn|pip|pip3|cargo|go)\s+(i|install|add|get)\b/i.test(cmd)) warnings.push("Installs packages from the internet.");
        if (/\bgit\s+(push|reset\s+--hard|clean)\b/i.test(cmd)) warnings.push("Git command that can publish or discard work.");
        preview = { summary: `Run command in ${ws.name}`, command: cmd, risk: "high", warnings };
        break;
      }
      default:
        throw new WorkspaceError(`Unknown change type.`);
    }

    pending.set(id, { id, wsId, req, createdAt: Date.now() });
    return { actionId: id, tool: req.tool, ...preview };
  }

  function rejectChange(actionId: string): void {
    pending.delete(actionId);
  }

  function journalDir(wsId: string) {
    return path.join(dataDir, "checkpoints", wsId);
  }

  function saveJournal(entry: JournalEntry) {
    atomicWrite(path.join(journalDir(entry.wsId), `${entry.id}.json`), JSON.stringify(entry));
  }

  function snapshot(abs: string, rel: string): JournalFile & { tooLarge?: boolean } {
    try {
      const st = fs.statSync(abs);
      if (!st.isFile()) return { path: rel, existed: false, beforeB64: null, afterHash: null };
      if (st.size > MAX_JOURNAL_FILE_BYTES) return { path: rel, existed: true, beforeB64: null, afterHash: null, tooLarge: true };
      return { path: rel, existed: true, beforeB64: fs.readFileSync(abs).toString("base64"), afterHash: null };
    } catch {
      return { path: rel, existed: false, beforeB64: null, afterHash: null };
    }
  }

  async function applyChange(wsId: string, actionId: string): Promise<ApplyResult> {
    const ws = get(wsId);
    const act = pending.get(actionId);
    if (!act || act.wsId !== wsId) throw new WorkspaceError("This change expired or was already handled. Ask the AI to propose it again.", 410);
    pending.delete(actionId);
    if (ws.readOnly || ws.kind === "app") throw new WorkspaceError("This folder is read-only.", 403);
    const req = act.req;
    const changeId = "chg_" + crypto.randomBytes(5).toString("hex");
    const entry: JournalEntry = { id: changeId, wsId, ts: Date.now(), tool: req.tool, summary: "", files: [], undoable: true };

    switch (req.tool) {
      case "write_file": {
        const { abs, rel } = resolveSafe(ws, req.path);
        const snap = snapshot(abs, rel);
        let content = req.content;
        if (snap.existed && snap.beforeB64) content = toEol(content, detectEol(Buffer.from(snap.beforeB64, "base64").toString("utf8")));
        atomicWrite(abs, content);
        snap.afterHash = sha1(content);
        entry.files.push(snap);
        entry.undoable = !(snap as any).tooLarge;
        entry.summary = `${snap.existed ? "Overwrote" : "Created"} ${rel}`;
        break;
      }
      case "edit_file": {
        const { abs, rel } = resolveSafe(ws, req.path);
        const original = readTextForEdit(abs, rel);
        const updated = applyEdits(original, rel, req.edits, Boolean(req.replaceAll));
        const snap = snapshot(abs, rel);
        atomicWrite(abs, updated);
        snap.afterHash = sha1(updated);
        entry.files.push(snap);
        entry.undoable = !(snap as any).tooLarge;
        entry.summary = `Edited ${rel}`;
        break;
      }
      case "delete_file": {
        const { abs, rel } = resolveSafe(ws, req.path);
        const snap = snapshot(abs, rel);
        if (fs.statSync(abs).isDirectory()) {
          fs.rmdirSync(abs);
          entry.createdDir = undefined;
          entry.move = undefined;
          entry.undoable = false;
        } else {
          fs.unlinkSync(abs);
          entry.undoable = !(snap as any).tooLarge;
        }
        snap.afterHash = null;
        entry.files.push(snap);
        entry.summary = `Deleted ${rel}`;
        break;
      }
      case "move_file": {
        const a = resolveSafe(ws, req.from);
        const b = resolveSafe(ws, req.to);
        if (fs.existsSync(b.abs)) throw new WorkspaceError(`${b.rel} already exists.`);
        fs.mkdirSync(path.dirname(b.abs), { recursive: true });
        fs.renameSync(a.abs, b.abs);
        entry.move = { from: a.rel, to: b.rel };
        entry.summary = `Moved ${a.rel} -> ${b.rel}`;
        break;
      }
      case "make_dir": {
        const { abs, rel } = resolveSafe(ws, req.path);
        const existed = fs.existsSync(abs);
        fs.mkdirSync(abs, { recursive: true });
        if (!existed) entry.createdDir = rel;
        entry.undoable = !existed;
        entry.summary = existed ? `Folder already existed: ${rel}` : `Created folder ${rel}`;
        break;
      }
      case "run_command": {
        if (!ws.allowCommands) throw new WorkspaceError("Commands are turned off for this folder.", 403);
        const timeout = Math.max(5, Math.min(600, Math.floor(req.timeoutSec || 120))) * 1000;
        const r = await runShell(req.command, ws.rootPath, timeout);
        return {
          tool: "run_command",
          summary: r.timedOut ? `Command timed out after ${timeout / 1000}s` : `Command exited with code ${r.exitCode}`,
          undoable: false,
          output: r.output || "(no output)",
          exitCode: r.exitCode,
          timedOut: r.timedOut,
        };
      }
    }

    saveJournal(entry);
    if (ws.kind === "uploaded") {
      // keep upload byte accounting roughly right
      try {
        const reg = loadRegistry();
        const rec = reg.find((w) => w.id === ws.id);
        if (rec) {
          rec.bytes = dirSize(ws.rootPath);
          saveRegistry(reg);
        }
      } catch {
        // best effort
      }
    }
    return { tool: req.tool, summary: entry.summary, changeId, undoable: entry.undoable };
  }

  function listChanges(wsId: string, limit = 50) {
    get(wsId);
    const dir = journalDir(wsId);
    if (!fs.existsSync(dir)) return [];
    const out: Array<Pick<JournalEntry, "id" | "ts" | "tool" | "summary" | "undoable" | "undone">> = [];
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith(".json")) continue;
      try {
        const e: JournalEntry = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
        out.push({ id: e.id, ts: e.ts, tool: e.tool, summary: e.summary, undoable: e.undoable, undone: e.undone });
      } catch {
        // skip corrupt entries
      }
    }
    return out.sort((a, b) => b.ts - a.ts).slice(0, limit);
  }

  function undoChange(wsId: string, changeId: string, force = false): { summary: string } {
    const ws = get(wsId);
    if (ws.readOnly || ws.kind === "app") throw new WorkspaceError("This folder is read-only.", 403);
    if (!/^chg_[a-f0-9]+$/.test(changeId)) throw new WorkspaceError("Invalid change id.");
    const file = path.join(journalDir(wsId), `${changeId}.json`);
    let entry: JournalEntry;
    try {
      entry = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      throw new WorkspaceError("Change record not found.", 404);
    }
    if (entry.undone) throw new WorkspaceError("This change was already undone.");
    if (!entry.undoable) throw new WorkspaceError("This change cannot be undone automatically (too large or not reversible).");

    if (entry.move) {
      const from = resolveSafe(ws, entry.move.from);
      const to = resolveSafe(ws, entry.move.to);
      if (fs.existsSync(from.abs)) throw new WorkspaceError(`Cannot undo: ${entry.move.from} exists again.`);
      if (!fs.existsSync(to.abs)) throw new WorkspaceError(`Cannot undo: ${entry.move.to} is gone.`);
      fs.mkdirSync(path.dirname(from.abs), { recursive: true });
      fs.renameSync(to.abs, from.abs);
    } else if (entry.createdDir) {
      const d = resolveSafe(ws, entry.createdDir);
      if (fs.existsSync(d.abs) && fs.readdirSync(d.abs).length === 0) fs.rmdirSync(d.abs);
    } else {
      // Refuse to clobber later edits unless forced.
      if (!force) {
        for (const f of entry.files) {
          if (f.afterHash === null) continue;
          const { abs } = resolveSafe(ws, f.path);
          if (fs.existsSync(abs) && sha1(fs.readFileSync(abs)) !== f.afterHash) {
            throw new WorkspaceError(`${f.path} was modified after this change. Undoing would discard those newer edits (use force to override).`, 409);
          }
        }
      }
      for (const f of entry.files) {
        const { abs } = resolveSafe(ws, f.path);
        if (f.existed && f.beforeB64 !== null) atomicWrite(abs, Buffer.from(f.beforeB64, "base64"));
        else if (!f.existed && fs.existsSync(abs)) fs.unlinkSync(abs);
      }
    }
    entry.undone = true;
    saveJournal(entry);
    return { summary: `Undid: ${entry.summary}` };
  }

  // ---- uploads (attach a folder from the browser: stored as a managed copy) -----------------------------------------

  function dirSize(dir: string): number {
    let total = 0;
    const stack = [dir];
    while (stack.length) {
      const d = stack.pop()!;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.isFile()) total += fs.statSync(p).size;
      }
    }
    return total;
  }

  function createUploadWorkspace(name: string): WorkspaceRecord {
    const slug = (name || "folder").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "folder";
    const dir = path.join(dataDir, "uploads", `${slug}-${crypto.randomBytes(3).toString("hex")}`);
    fs.mkdirSync(dir, { recursive: true });
    const rec: WorkspaceRecord = {
      id: "ws_" + crypto.randomBytes(5).toString("hex"),
      name: (name || "Uploaded folder").slice(0, 80),
      rootPath: fs.realpathSync(dir),
      kind: "uploaded",
      readOnly: false,
      allowCommands: false,
      createdAt: Date.now(),
      bytes: 0,
    };
    const reg = loadRegistry();
    reg.push(rec);
    saveRegistry(reg);
    return rec;
  }

  function writeUploadFiles(wsId: string, files: Array<{ path: string; content?: string; base64?: string }>) {
    const ws = get(wsId);
    if (ws.kind !== "uploaded") throw new WorkspaceError("Files can only be uploaded into an uploaded copy.", 403);
    let written = 0;
    let skipped = 0;
    let bytes = ws.bytes ?? 0;
    for (const f of files) {
      try {
        const rel = String(f.path || "").replace(/\\/g, "/").replace(/^\/+/, "");
        if (!rel) {
          skipped++;
          continue;
        }
        const segs = rel.split("/");
        if (segs.some((s) => IGNORED_DIRS.has(s)) || sensitiveReason(rel)) {
          skipped++;
          continue;
        }
        const { abs } = resolveSafe(ws, rel);
        const data = typeof f.base64 === "string" ? Buffer.from(f.base64, "base64") : Buffer.from(String(f.content ?? ""), "utf8");
        if (data.length > MAX_UPLOAD_FILE_BYTES || bytes + data.length > MAX_UPLOAD_TOTAL_BYTES) {
          skipped++;
          continue;
        }
        atomicWrite(abs, data);
        bytes += data.length;
        written++;
      } catch {
        skipped++;
      }
    }
    const reg = loadRegistry();
    const rec = reg.find((w) => w.id === wsId);
    if (rec) {
      rec.bytes = bytes;
      saveRegistry(reg);
    }
    return { written, skipped, bytes };
  }

  return {
    dataDir,
    list,
    get,
    link,
    unlink,
    updateSettings,
    validateRoot,
    resolveSafe,
    listDir,
    listEntries,
    readFile,
    readRaw,
    inspectPath,
    quickFind,
    gitBranch,
    search,
    findFiles,
    projectMap,
    proposeChange,
    applyChange,
    rejectChange,
    listChanges,
    undoChange,
    createUploadWorkspace,
    writeUploadFiles,
  };
}

export type WorkspaceManager = ReturnType<typeof createWorkspaceManager>;
