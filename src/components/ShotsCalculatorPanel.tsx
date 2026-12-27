import React from "react";
import { Calculator } from "lucide-react";
import type { getThemeConfig } from "../lib/themeConfig";
import { computeCalculatedShots, parseCalcInputs, MAX_SCENES } from "../lib/shotsCalc";

interface ShotsCalculatorPanelProps {
  theme: ReturnType<typeof getThemeConfig>;
  /** Length of the video from the Studio slider, in minutes (for the "Sync Video" button). */
  videoDuration: number;
  mins: string;
  secs: string;
  shotSec: string;
  feedback: string | null;
  onChange: (mins: string, secs: string, shotSec: string) => void;
  /** Tidies the text of a box when it loses focus (does not change the scene count). */
  onNormalize: (mins: string, secs: string, shotSec: string) => void;
  onApply: (scenes: number) => void;
  onClose: () => void;
}

/** Duration-based Shots Calculator: video length / seconds per shot = number of scenes. */
export const ShotsCalculatorPanel: React.FC<ShotsCalculatorPanelProps> = ({ theme, videoDuration, mins, secs, shotSec, feedback, onChange, onNormalize, onApply, onClose }) => {
  const { mins: parsedMins, secs: parsedSecs, shot: parsedShot } = parseCalcInputs(mins, secs, shotSec);
  const { totalSeconds, totalShots } = computeCalculatedShots(parsedMins, parsedSecs, parsedShot);
  const cappedShots = Math.min(MAX_SCENES, totalShots);

  return (
    <div
      className="border-b p-4 space-y-3 font-mono z-30 shrink-0"
      style={{ backgroundColor: theme.cardBg, borderColor: `${theme.accentColor}40` }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5" style={{ color: theme.textColorCode }}>
          <Calculator className="h-3.5 w-3.5" style={{ color: theme.accentColor }} /> Duration-Based Shots Calculator
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(String(videoDuration), "0", shotSec)}
            className="text-[10px] font-bold px-2 py-0.5 rounded border cursor-pointer transition-colors"
            style={{
              backgroundColor: `${theme.secondaryAccentColor}18`,
              color: theme.textColorCode,
              borderColor: `${theme.secondaryAccentColor}50`,
            }}
            title="Load Video Duration from left studio slider"
           aria-label="Load Video Duration from left studio slider">
            Sync Video ({videoDuration}m)
          </button>
          <button
            type="button"
            onClick={() => onClose()}
            className="text-[10px] font-bold px-2 py-0.5 rounded cursor-pointer transition-colors"
            style={{
              backgroundColor: "rgba(127, 29, 29, 0.25)",
              color: theme.textColorCode,
              border: "1px solid rgba(239, 68, 110, 0.45)"
            }}
          >
            CLOSE
          </button>
        </div>
      </div>

      {/* Calculator Inputs */}
      <div className="grid grid-cols-3 gap-2.5">
        <div>
          <label className="text-[9px] text-gray-400 block mb-1 font-bold">VIDEO MINS</label>
          <input
            type="number"
            min="0"
            max="240"
            value={mins}
            onChange={(e) => onChange(e.target.value, secs, shotSec)}
            onBlur={() => {
              const clean = String(Math.max(0, parseInt(mins, 10) || 0));
              onNormalize(clean, secs, shotSec);
            }}
            className="w-full rounded-lg px-2.5 py-1.5 text-xs font-bold font-mono focus:outline-none border"
            style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}45`, color: theme.textColorCode }}
          />
        </div>
        <div>
          <label className="text-[9px] text-gray-400 block mb-1 font-bold">VIDEO SECS</label>
          <input
            type="number"
            min="0"
            max="59"
            value={secs}
            onChange={(e) => onChange(mins, e.target.value, shotSec)}
            onBlur={() => {
              const clean = String(Math.min(59, Math.max(0, parseInt(secs, 10) || 0)));
              onNormalize(mins, clean, shotSec);
            }}
            className="w-full rounded-lg px-2.5 py-1.5 text-xs font-bold font-mono focus:outline-none border"
            style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}45`, color: theme.textColorCode }}
          />
        </div>
        <div>
          <label className="text-[9px] text-gray-400 block mb-1 font-bold">SHOT TIME (SEC)</label>
          <input
            type="number"
            min="1"
            max="120"
            value={shotSec}
            onChange={(e) => onChange(mins, secs, e.target.value)}
            onBlur={() => {
              const clean = String(Math.max(1, parseInt(shotSec, 10) || 1));
              onNormalize(mins, secs, clean);
            }}
            className="w-full rounded-lg px-2.5 py-1.5 text-xs font-bold font-mono focus:outline-none border"
            style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}45`, color: theme.textColorCode }}
          />
        </div>
      </div>

      {/* Quick Shot Duration Presets */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="opacity-70 mr-1" style={{ color: theme.textColorCode }}>Presets:</span>
        {[4, 5, 6, 8, 10, 12].map((secPreset) => {
          const isActive = shotSec.trim() !== "" && parsedShot === secPreset;
          return (
            <button
              key={secPreset}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(mins, secs, String(secPreset))}
              className="px-2 py-0.5 rounded-lg border font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: isActive ? theme.accentColor : theme.inputBg,
                borderColor: isActive ? theme.accentColor : `${theme.accentColor}30`,
                color: isActive ? "#ffffff" : theme.textColorCode,
              }}
            >
              {secPreset}s
            </button>
          );
        })}
      </div>

      {/* Live Calculation Breakdown & Explicit Apply Button */}
      <div className="p-3 rounded-xl border space-y-2 text-[11px]" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}30` }}>
        <div className="space-y-1 font-bold" style={{ color: theme.textColorCode }}>
          <div className="flex justify-between border-b py-1" style={{ borderColor: `${theme.accentColor}15` }}>
            <span>Video Duration:</span>
            <span>
              {parsedMins}m {parsedSecs}s ({totalSeconds} total sec)
            </span>
          </div>
          <div className="flex justify-between border-b py-1" style={{ borderColor: `${theme.accentColor}15` }}>
            <span>Shot Duration:</span>
            <span>{parsedShot} seconds / shot</span>
          </div>
          <div className="flex justify-between pt-1 items-center">
            <span>Total Shots Required:</span>
            <span className="text-sm font-black" style={{ color: theme.accentColor }}>
              {totalShots} {totalShots === 1 ? "shot" : "shots"}
              {totalSeconds > 0 ? ` (${totalSeconds}s ÷ ${parsedShot}s)` : ""}
            </span>
          </div>
        </div>

        {totalShots > 500 && (
          <p className="text-[10px] font-bold text-amber-500" role="alert">
            {totalShots} shots are needed but the maximum is 500 scenes. Use a longer shot time or split the video into parts.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={totalShots <= 0}
            onClick={() => {
              onApply(Math.max(1, cappedShots));
            }}
            className="px-3 py-1.5 rounded-xl font-bold text-[11px] text-white cursor-pointer disabled:opacity-45 transition-all"
            style={{ backgroundColor: theme.secondaryAccentColor }}
          >
            Apply {cappedShots > 0 ? cappedShots : 0} Shots to Scenes
          </button>
          {feedback && (
            <span className="text-[10px] font-bold" style={{ color: theme.secondaryAccentColor }}>
              ✓ {feedback}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
