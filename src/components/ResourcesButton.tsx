/** Header icon that opens the Resources panel. */
import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1)} GB`;

function Meter({ label, value, percent, note, color }: { label: string; value: string; percent: number; note: string; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between gap-2 font-bold"><span className="min-w-0">{label}</span><span className="tabular-nums shrink-0">{value}</span></div>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} className="h-2 rounded-full bg-black/30 overflow-hidden">
        <div className="h-full" style={{ width: `${Math.min(100, percent)}%`, backgroundColor: color }} />
      </div>
      <p className="opacity-75">{note}</p>
    </div>
  );
}

export function ResourcesButton({ colors, buttonClass }: { colors: { accent: string; text: string; card: string; border: string }; buttonClass: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = async () => {
    try {
      const res = await fetch("/api/resources");
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setMessage("Resource numbers are not available.");
    }
  };
  useEffect(() => {
    if (!open) return;
    void load();
    const timer = setInterval(load, 3000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unload = async (scope: "vram" | "all") => {
    if (!window.confirm("Unload now? An answer that is being written will stop.")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/resources/unload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scope }) });
      setMessage(res.ok ? "Unloaded." : "Could not unload.");
      await load();
    } catch {
      setMessage("Could not unload.");
    } finally {
      setBusy(false);
    }
  };
  const action = "flex-1 rounded-xl px-3 py-2 font-bold text-white cursor-pointer disabled:opacity-50";

  return (
    <div className="relative">
      <button type="button" className={buttonClass} title="Resources" aria-label="Resources" aria-expanded={open} onClick={() => { setMessage(""); setOpen(!open); }}>
        <Activity className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <div role="dialog" aria-label="Resources" className="absolute right-0 top-full mt-2 z-50 w-80 max-w-[90vw] max-h-[75vh] overflow-y-auto overscroll-contain rounded-2xl border p-4 space-y-4 text-xs text-left shadow-2xl" style={{ backgroundColor: colors.card, borderColor: colors.border, color: colors.text }}>
          <div className="flex justify-between">
            <h2 className="text-sm font-extrabold">Resources</h2>
            <button type="button" className="cursor-pointer" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
          </div>
          {!data && !message && <p>Reading…</p>}
          {data && (
            <>
              <Meter label="RAM" value={`${gb(data.ram.used)} of ${gb(data.ram.total)}`} percent={(100 * data.ram.used) / data.ram.total} note={`Free ${gb(data.ram.total - data.ram.used)}`} color={colors.accent} />
              {data.gpu ? (
                <Meter label={`GPU: ${data.gpu.name}`} value={`${gb(data.gpu.used)} of ${gb(data.gpu.total)}`} percent={(100 * data.gpu.used) / data.gpu.total} note={`Load ${data.gpu.load}% · ${data.gpu.temp} °C · free ${gb(data.gpu.total - data.gpu.used)}`} color={colors.accent} />
              ) : (
                <p><strong>GPU:</strong> live numbers need an NVIDIA card and driver.</p>
              )}
              <Meter label="CPU" value={`${data.cpu.percent}%`} percent={data.cpu.percent} note={`${data.cpu.threads} threads · ${data.cpu.name}`} color={colors.accent} />
              <p><strong>Disk space for models:</strong> {data.disk ? `${gb(data.disk.free)} free of ${gb(data.disk.total)}` : "unknown"}</p>
              <div>
                <p className="font-bold">Loaded now</p>
                {data.loaded.length ? data.loaded.map((m: string) => <p key={m} className="break-words">{m}</p>) : <p>No model is loaded.</p>}
              </div>
            </>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={busy} className={action} style={{ backgroundColor: colors.accent }} onClick={() => void unload("vram")}>Free up VRAM</button>
            <button type="button" disabled={busy} className={action} style={{ backgroundColor: colors.accent }} onClick={() => void unload("all")}>Unload all models</button>
          </div>
          <p className="opacity-75">Free up VRAM stops the built-in engine. Unload all also unloads Ollama models. Models in LM Studio must be unloaded there.</p>
          {message && <p role="status">{message}</p>}
        </div>
      )}
    </div>
  );
}
