/** Sends one prompt to two models and shows the answers side by side. The chat itself is not changed. */
import React, { useState } from "react";

export interface CompareChoice { key: string; label: string; provider: string; modelId: string; baseUrl?: string }
interface Props {
  choices: CompareChoice[];
  prompt: string;
  ask: (choice: CompareChoice, prompt: string, signal: AbortSignal) => Promise<string>;
  onClose: () => void;
}

export function CompareModels({ choices, prompt, ask, onClose }: Props) {
  const [keys, setKeys] = useState([choices[0]?.key || "", choices[1]?.key || choices[0]?.key || ""]);
  const [answers, setAnswers] = useState(["", ""]);
  const [busy, setBusy] = useState(false);
  const controller = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => controller.current?.abort(), []);

  const run = async () => {
    const own = (controller.current = new AbortController());
    setBusy(true);
    setAnswers(["Waiting…", "Waiting…"]);
    await Promise.all(keys.map(async (key, i) => {
      let text: string;
      try {
        const choice = choices.find((c) => c.key === key);
        text = choice ? (await ask(choice, prompt, own.signal)) || "The model returned nothing." : "Choose a model.";
      } catch (err: any) {
        text = `Failed: ${err?.message || "unknown error"}`;
      }
      if (!own.signal.aborted) setAnswers((a) => a.map((x, n) => (n === i ? text : x)));
    }));
    setBusy(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Compare models" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="w-full max-w-5xl max-h-[85vh] overflow-y-auto overscroll-contain rounded-2xl border border-[#2A2F3A] bg-[#181B23] p-6 text-[#E6E8EE] space-y-3 text-sm">
        <p className="whitespace-pre-wrap max-h-24 overflow-y-auto">{prompt}</p>
        <div className="flex gap-2">
          <button type="button" autoFocus disabled={busy} onClick={() => void run()} className="rounded-xl bg-[#4F46E5] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50">{busy ? "Comparing…" : "Compare"}</button>
          <button type="button" onClick={onClose} className="rounded-xl border border-[#2A2F3A] px-4 py-2 cursor-pointer">Close</button>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <section key={i} className="min-w-0 space-y-2">
              <select aria-label={`Model ${i + 1}`} value={keys[i]} disabled={busy} onChange={(e) => setKeys(keys.map((k, n) => (n === i ? e.target.value : k)))} className="w-full rounded-lg border border-[#2A2F3A] bg-[#11131A] px-2 py-2">
                {choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <div className="whitespace-pre-wrap break-words rounded-xl border border-[#2A2F3A] p-3" aria-live="polite">{answers[i]}</div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
