/**
 * Protects API keys saved in `.env` with the operating system's own encryption, without any native add-on:
 *  - inside the desktop app (Electron): `safeStorage` (Windows DPAPI, macOS Keychain, Linux libsecret)
 *  - in a normal Node run on Windows: DPAPI through PowerShell (`ConvertFrom-SecureString`, tied to your Windows user)
 * A protected value looks like `enc:v1:dpapi:<hex>` or `enc:v1:electron:<base64>`. Other systems keep plain text
 * (owner-only file) and the app says so. Saving never fails because of this: if protecting or the round-trip check
 * fails, the plain value is stored instead and the reason is reported.
 */
import { execFile } from "child_process";

export const SECRET_ENV_KEYS = ["GEMINI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"] as const;
const PREFIX = "enc:v1:";

export interface SecretBackend {
  id: "electron" | "dpapi";
  label: string;
  encrypt(plain: string): Promise<string>;
  decrypt(payload: string): Promise<string>;
}

export function isProtectedValue(value: string | undefined | null): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export type RunCommand = (file: string, args: string[], stdin: string) => Promise<{ code: number; stdout: string; stderr: string }>;

export const defaultRun: RunCommand = (file, args, stdin) =>
  new Promise((resolve) => {
    try {
      const child = execFile(file, args, { timeout: 20000, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
        const code = err ? (typeof (err as any).code === "number" ? (err as any).code : 1) : 0;
        resolve({ code, stdout: String(stdout ?? ""), stderr: String(stderr ?? "") });
      });
      child.stdin?.on("error", () => undefined);
      child.stdin?.end(stdin);
    } catch (e) {
      resolve({ code: 1, stdout: "", stderr: String(e) });
    }
  });

const PS_ARGS = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command"];
const PS_ENCRYPT =
  "$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.Encoding]::UTF8; $p=[Console]::In.ReadToEnd(); " +
  "$s=ConvertTo-SecureString -String $p -AsPlainText -Force; ConvertFrom-SecureString -SecureString $s";
const PS_DECRYPT =
  "$ErrorActionPreference='Stop'; $c=([Console]::In.ReadToEnd()).Trim(); $s=ConvertTo-SecureString -String $c; " +
  "$b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { [Console]::OutputEncoding=[Text.Encoding]::UTF8; " +
  "[Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }";

/** Windows DPAPI through PowerShell. The secret is passed on stdin, never on the command line. */
export function createDpapiBackend(run: RunCommand = defaultRun): SecretBackend {
  return {
    id: "dpapi",
    label: "Windows (DPAPI, tied to your Windows account)",
    async encrypt(plain) {
      const r = await run("powershell.exe", [...PS_ARGS, PS_ENCRYPT], plain);
      const out = r.stdout.replace(/^\uFEFF/, "").trim();
      if (r.code !== 0 || !/^[0-9a-fA-F]{40,}$/.test(out)) throw new Error("Windows could not encrypt the key.");
      return out;
    },
    async decrypt(payload) {
      if (!/^[0-9a-fA-F]{40,}$/.test(payload)) throw new Error("Stored key has an invalid format.");
      const r = await run("powershell.exe", [...PS_ARGS, PS_DECRYPT], payload);
      const out = r.stdout.replace(/^\uFEFF/, "");
      if (r.code !== 0 || !out) throw new Error("Windows could not decrypt the key (saved by another Windows user?).");
      return out;
    },
  };
}

interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(s: string): Buffer;
  decryptString(b: Buffer): string;
}

export function createElectronBackend(safeStorage: SafeStorageLike): SecretBackend {
  return {
    id: "electron",
    label: "Operating system keychain (via the desktop app)",
    async encrypt(plain) {
      return safeStorage.encryptString(plain).toString("base64");
    },
    async decrypt(payload) {
      return safeStorage.decryptString(Buffer.from(payload, "base64"));
    },
  };
}

/** Picks the best available backend, or null when this system cannot protect keys. */
export function detectBackend(opts: { platform?: string; electronSafeStorage?: SafeStorageLike | null; run?: RunCommand; disabled?: boolean } = {}): SecretBackend | null {
  if (opts.disabled) return null;
  try {
    const ss = opts.electronSafeStorage;
    if (ss && ss.isEncryptionAvailable()) return createElectronBackend(ss);
  } catch {
    // fall through
  }
  if ((opts.platform ?? process.platform) === "win32") return createDpapiBackend(opts.run);
  return null;
}

/** Loads Electron's safeStorage when running inside the desktop app. */
export function getElectronSafeStorage(): SafeStorageLike | null {
  try {
    if (!process.versions?.electron) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require("electron");
    return electron?.safeStorage ?? null;
  } catch {
    return null;
  }
}

export interface ProtectResult {
  stored: string;
  protected: boolean;
  reason?: string;
}

/** Encrypts `plain` and checks that it can be decrypted again; otherwise returns the plain value with a reason. */
export async function protectValue(plain: string, backend: SecretBackend | null): Promise<ProtectResult> {
  if (!plain) return { stored: plain, protected: false };
  if (isProtectedValue(plain)) return { stored: plain, protected: true };
  if (!backend) return { stored: plain, protected: false, reason: "This system has no key protection available." };
  try {
    const payload = await backend.encrypt(plain);
    const back = await backend.decrypt(payload);
    if (back !== plain) throw new Error("round-trip check failed");
    return { stored: `${PREFIX}${backend.id}:${payload}`, protected: true };
  } catch (e) {
    return { stored: plain, protected: false, reason: `Could not protect the key (${(e as Error).message}); it was saved as plain text.` };
  }
}

/** Reverse of protectValue. Throws when the value cannot be read on this machine / by this user. */
export async function unprotectValue(stored: string, backend: SecretBackend | null): Promise<string> {
  if (!isProtectedValue(stored)) return stored;
  const rest = stored.slice(PREFIX.length);
  const idx = rest.indexOf(":");
  const id = rest.slice(0, idx);
  const payload = rest.slice(idx + 1);
  if (!backend || backend.id !== id) throw new Error(`This key was protected with "${id}", which is not available here.`);
  return backend.decrypt(payload);
}

/**
 * Decrypts every protected secret in `env` in place. Keys that cannot be read are removed from `env` (so a broken
 * ciphertext is never sent to an AI provider) and listed in `failed`.
 */
export async function unprotectEnv(env: Record<string, string | undefined>, backend: SecretBackend | null): Promise<{ decrypted: string[]; failed: Array<{ key: string; reason: string }> }> {
  const decrypted: string[] = [];
  const failed: Array<{ key: string; reason: string }> = [];
  for (const key of SECRET_ENV_KEYS) {
    const v = env[key];
    if (!isProtectedValue(v)) continue;
    try {
      env[key] = await unprotectValue(v as string, backend);
      decrypted.push(key);
    } catch (e) {
      delete env[key];
      failed.push({ key, reason: (e as Error).message });
    }
  }
  return { decrypted, failed };
}

/** Reads which secrets in the text of a `.env` file are protected / plain, without decrypting anything. */
export function summarizeEnvFile(text: string): { protectedKeys: string[]; plainKeys: string[] } {
  const protectedKeys: string[] = [];
  const plainKeys: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 0) continue;
    const key = t.slice(0, eq).trim();
    const value = t.slice(eq + 1).trim();
    if (!(SECRET_ENV_KEYS as readonly string[]).includes(key) || !value) continue;
    (isProtectedValue(value) ? protectedKeys : plainKeys).push(key);
  }
  return { protectedKeys, plainKeys };
}
