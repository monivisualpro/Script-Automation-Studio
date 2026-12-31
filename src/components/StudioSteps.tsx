/** Studio navigation (Home shows everything, or one step at a time). */
import React from "react";

export type StudioStep = "input" | "script" | "scenes" | "publish" | "all";
const STEPS: [StudioStep, string][] = [["all", "Home"], ["input", "1. Input"], ["script", "2. Script"], ["scenes", "3. Scenes"], ["publish", "4. Publish"]];

interface Colors { color: string; border: string; accent: string }
const button = "min-h-[36px] rounded-xl border px-4 py-1.5 text-xs font-bold cursor-pointer";

export function StudioSteps({ step, onStep, color, border, accent }: Colors & { step: StudioStep; onStep: (s: StudioStep) => void }) {
  return (
    <nav aria-label="Studio steps" className="flex flex-wrap gap-2">
      {STEPS.map(([id, label]) => (
        <button key={id} type="button" aria-current={step === id ? "step" : undefined} onClick={() => onStep(id)} className={button}
          style={step === id ? { backgroundColor: accent, borderColor: accent, color: "#FFFFFF" } : { color, borderColor: border }}>
          {label}
        </button>
      ))}
    </nav>
  );
}
