import React, { useCallback, useEffect, useState } from "react";
import { Loader2, ShieldCheck, ShieldAlert } from "lucide-react";

interface Status {
  available: boolean;
  backend: string | null;
  disabled: boolean;
  protectedKeys: string[];
  plainKeys: string[];
}

interface Props {
  textColor: string;
  mutedColor: string;
  borderColor: string;
  background: string;
  accent: string;
  /** Change this value (e.g. after saving a key) to reload the status. */
  refreshKey?: number | string;
}

const NAMES: Record<string, string> = { GEMINI_API_KEY: "Gemini", OPENAI_API_KEY: "OpenAI", ANTHROPIC_API_KEY: "Claude" };
const list = (keys: string[]) => keys.map((k) => NAMES[k] || k).join(", ");

/** Tells the user how their saved API keys are stored and offers to protect keys saved earlier. */
export const KeyProtectionNotice: React.FC<Props> = ({ textColor, mutedColor, borderColor, background, accent, refreshKey }) => {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/user/key-protection");
      if (res.ok) setStatus(await res.json());
    } catch {
      // the notice is optional
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const protect = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/user/protect-keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not protect the keys.");
      setMessage(data.problems?.length ? data.problems.join(" ") : `Protected: ${list(data.protectedNow || []) || "nothing to do"}.`);
      await load();
    } catch (e: any) {
      setMessage(e?.message || "Could not protect the keys.");
    } finally {
      setBusy(false);
    }
  };

  if (!status) return null;
  const hasAnyKey = status.protectedKeys.length + status.plainKeys.length > 0;
  let headline: string;
  let good = false;
  if (status.disabled) headline = "Key protection is switched off (SECURE_KEYS=off). Keys are stored as plain text in .env.";
  else if (!status.available) headline = "Keys are stored in your .env file (readable only by you). This system has no built-in key protection.";
  else if (!hasAnyKey) headline = `New keys will be protected by ${status.backend}.`;
  else if (status.plainKeys.length === 0) {
    headline = `Your saved keys (${list(status.protectedKeys)}) are protected by ${status.backend}.`;
    good = true;
  } else headline = `Not protected yet: ${list(status.plainKeys)} (stored as plain text in .env).`;

  const canProtect = status.available && !status.disabled && status.plainKeys.length > 0;
  return (
    <div className="mb-4 p-3 rounded-2xl border text-[11px] flex flex-wrap items-center gap-2" style={{ borderColor, backgroundColor: background, color: textColor }} role="status">
      {good ? <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: "#22C55E" }} /> : <ShieldAlert className="h-4 w-4 shrink-0" style={{ color: canProtect ? "#F59E0B" : mutedColor }} />}
      <span className="flex-1 min-w-[200px]" style={{ color: good ? textColor : mutedColor }}>
        {headline}
        {message ? ` ${message}` : ""}
      </span>
      {canProtect && (
        <button type="button" disabled={busy} onClick={protect} className="px-3 py-1.5 rounded-xl font-bold text-white cursor-pointer disabled:opacity-50 flex items-center gap-1.5" style={{ backgroundColor: accent }}>
          {busy && <Loader2 className="h-3 w-3 animate-spin" />}
          <span>Protect saved keys now</span>
        </button>
      )}
    </div>
  );
};
