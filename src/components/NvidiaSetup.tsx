/** Settings > AI & Engine: download the CUDA engine for NVIDIA cards. */
import React, { useEffect, useState } from "react";

export function NvidiaSetup() {
  const [status, setStatus] = useState<{ supported: boolean; running: boolean; done: boolean; ok: boolean; log: string[] } | null>(null);
  const [error, setError] = useState("");
  const call = async (method: "GET" | "POST") => {
    try {
      const res = await fetch("/api/nvidia-setup", { method });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStatus(data);
    } catch (err: any) {
      setError(err?.message || "Setup is not available.");
    }
  };
  useEffect(() => void call("GET"), []);
  useEffect(() => {
    if (!status?.running) return;
    const timer = setInterval(() => void call("GET"), 2000);
    return () => clearInterval(timer);
  }, [status?.running]);

  if (!status?.supported) return null;
  return (
    <div className="space-y-2 rounded-xl border border-[#818CF8]/40 p-3 text-xs">
      <p className="font-bold">NVIDIA GPU environment (CUDA)</p>
      <p>Downloads the official llama.cpp CUDA engine (about 750 MB), checks SHA-256 and installs it into your engine folder. Needs an NVIDIA driver.</p>
      <button
        type="button"
        disabled={status.running}
        onClick={() => {
          if (!window.confirm("Download about 750 MB now? The running engine will be stopped.")) return;
          setError("");
          void call("POST");
        }}
        className="rounded-xl bg-[#4F46E5] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
      >
        {status.running ? "Downloading…" : "Download NVIDIA environment"}
      </button>
      {(status.running || status.done) && <pre aria-live="polite" className="whitespace-pre-wrap break-words max-h-32 overflow-y-auto">{status.log.join("\n")}</pre>}
      {status.done && <p role="status">{status.ok ? "Installed. Start the engine again." : "Setup failed; see the lines above."}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
