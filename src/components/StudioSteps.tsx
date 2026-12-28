/** Studio navigation (Home, one step at a time, or everything) and the Home screen with one-click presets. */
import React from "react";

export type StudioStep = "home" | "input" | "script" | "scenes" | "publish" | "all";
const STEPS: [StudioStep, string][] = [["home", "Home"], ["input", "1. Input"], ["script", "2. Script"], ["scenes", "3. Scenes"], ["publish", "4. Publish"], ["all", "Show all"]];

export interface Preset { name: string; about: string; tone: string; language: string; words: number }
export const PRESETS: Preset[] = [
  { name: "Short video", about: "Urdu Roman, friendly, 150 words", tone: "Warm Friendly Conversational", language: "urdu-roman", words: 150 },
  { name: "Story", about: "Urdu Roman, cinematic, 800 words", tone: "Cinematic Trailer Style", language: "urdu-roman", words: 800 },
  { name: "English explainer", about: "English, friendly, 500 words", tone: "Warm Friendly Conversational", language: "english", words: 500 },
];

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

export function StudioHome({ color, border, onStart, onChat, onModels }: Colors & { onStart: (p?: Preset) => void; onChat: () => void; onModels: () => void }) {
  const style = { color, borderColor: border };
  return (
    <section className="glass-card rounded-2xl border p-6 space-y-4" style={style} aria-label="Home">
      <h2 className="text-xl font-extrabold">What do you want to make?</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {PRESETS.map((p) => (
          <button key={p.name} type="button" onClick={() => onStart(p)} className="rounded-2xl border p-4 text-left cursor-pointer" style={style}>
            <span className="block text-sm font-bold">{p.name}</span>
            <span className="block text-xs opacity-80">{p.about}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} style={style} onClick={() => onStart()}>Start with my settings</button>
        <button type="button" className={button} style={style} onClick={onChat}>Open AI Workspace</button>
        <button type="button" className={button} style={style} onClick={onModels}>Set up models</button>
      </div>
    </section>
  );
}
