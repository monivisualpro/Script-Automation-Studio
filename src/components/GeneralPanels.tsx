/** Updates and Health check boxes for Settings > General. */
import React, { useState } from "react";
import { UpdateSettings, UpdateColors } from "./UpdatePanel";

export function GeneralPanels({ colors }: { colors: UpdateColors }) {
  const [items, setItems] = useState<{ ok: boolean; title: string; detail: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = "rounded-2xl border p-4 space-y-2";
  const check = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/health-check");
      if (!res.ok) throw new Error();
      setItems((await res.json()).items);
    } catch {
      setError("The check could not run.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <section className={box} style={{ borderColor: colors.border }}>
        <h3 className="font-bold">Updates</h3>
        {(window as any).desktopApp?.updates ? <UpdateSettings colors={colors} /> : <p>Updates are available in the installed desktop app.</p>}
      </section>
      <section className={box} style={{ borderColor: colors.border }}>
        <h3 className="font-bold">Health check</h3>
        <button type="button" disabled={busy} onClick={() => void check()} className="rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50" style={{ backgroundColor: colors.accent }}>
          {busy ? "Checking…" : items.length ? "Check again" : "Run check"}
        </button>
        {error && <p role="alert">{error}</p>}
        <ul className="space-y-2" aria-live="polite">
          {items.map((i) => (
            <li key={i.title} className="flex gap-2">
              <span aria-hidden="true" style={{ color: i.ok ? "#34D399" : "#FBBF24" }}>●</span>
              <span className="min-w-0">
                <strong className="block">{i.title}{i.ok ? "" : " (check)"}</strong>
                <span className="block break-words" style={{ color: colors.muted }}>{i.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
