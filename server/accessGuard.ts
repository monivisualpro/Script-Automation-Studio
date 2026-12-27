/**
 * Optional password for people who run the app on a network (HOST=0.0.0.0, Docker, a home server).
 * When APP_ACCESS_PASSWORD is set and the server is reachable from other machines, every request needs HTTP Basic
 * authentication (any user name + the password). Browsers show their own login box, so no UI is needed.
 * On the normal local setup (127.0.0.1) nothing changes.
 */
import crypto from "crypto";

export function parseBasicAuth(header: unknown): { user: string; password: string } | null {
  if (typeof header !== "string") return null;
  const m = /^Basic\s+([A-Za-z0-9+/=_-]+)\s*$/i.exec(header.trim());
  if (!m) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(m[1], "base64").toString("utf8");
  } catch {
    return null;
  }
  const idx = decoded.indexOf(":");
  if (idx < 0) return null;
  return { user: decoded.slice(0, idx), password: decoded.slice(idx + 1) };
}

/** Constant-time comparison (hashing first makes both inputs the same length). */
export function passwordsMatch(provided: string, expected: string): boolean {
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

type Req = { headers: Record<string, unknown> };
type Res = { status(code: number): Res; setHeader(name: string, value: string): unknown; end(body?: string): unknown };

/** Returns an Express-style middleware; with no password (or enforce=false) it does nothing. */
export function createAccessGuard(password: string | undefined, enforce: boolean) {
  const secret = (password || "").trim();
  return (req: Req, res: Res, next: () => void) => {
    if (!enforce || !secret) return next();
    const creds = parseBasicAuth(req.headers["authorization"]);
    if (creds && passwordsMatch(creds.password, secret)) return next();
    res.setHeader("WWW-Authenticate", 'Basic realm="Script Automation Studio", charset="UTF-8"');
    res.setHeader("Cache-Control", "no-store");
    res.status(401).end("Password required.");
  };
}
