import React from "react";
import type { getThemeConfig } from "../lib/themeConfig";

interface ScriptLengthCardProps {
  handleWordPreset: (...args: any[]) => any;
  panelShadow: any;
  scriptLengthType: "word_count" | "video_duration";
  setScriptLengthType: React.Dispatch<React.SetStateAction<"word_count" | "video_duration">>;
  setVideoDuration: React.Dispatch<React.SetStateAction<number>>;
  setWordCount: React.Dispatch<React.SetStateAction<number>>;
  theme: ReturnType<typeof getThemeConfig>;
  videoDuration: number;
  wordCount: number;
}

export const ScriptLengthCard: React.FC<ScriptLengthCardProps> = ({ handleWordPreset, panelShadow, scriptLengthType, setScriptLengthType, setVideoDuration, setWordCount, theme, videoDuration, wordCount }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-4 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div>
        <label className="text-xs font-mono uppercase tracking-widest block mb-2 font-extrabold" style={{ color: theme.textColorCode }}>
          Script Length
        </label>
        <div className="space-y-1.5 mb-2">
          <span className="text-[10px] font-mono uppercase tracking-wider block opacity-80" style={{ color: theme.textColorCode }}>
            Type
          </span>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl glass-card border" style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}30` }}>
            <button
              onClick={() => setScriptLengthType("word_count")}
              className={`glass-button py-2 px-2 text-[10px] xl:text-xs font-mono transition-all duration-300 border text-center cursor-pointer ${
                scriptLengthType === "word_count"
                  ? "rounded-[17px] font-extrabold shadow-md"
                  : "hover:opacity-100 opacity-70 rounded-xl"
              } hover:scale-102 active:scale-95`}
              style={scriptLengthType === "word_count" ? {
                backgroundColor: theme.accentColor,
                color: "#ffffff",
                borderColor: theme.accentColor
              } : {
                backgroundColor: `${theme.accentColor}10`,
                borderColor: `${theme.accentColor}40`,
                color: theme.textColorCode
              }}
            >
              ○ By Word Count
            </button>
            <button
              onClick={() => setScriptLengthType("video_duration")}
              className={`glass-button py-2 px-2 text-[10px] xl:text-xs font-mono transition-all duration-300 border text-center cursor-pointer ${
                scriptLengthType === "video_duration"
                  ? "rounded-[17px] font-extrabold shadow-md"
                  : "hover:opacity-100 opacity-70 rounded-xl"
              } hover:scale-102 active:scale-95`}
              style={scriptLengthType === "video_duration" ? {
                backgroundColor: theme.accentColor,
                color: "#ffffff",
                borderColor: theme.accentColor
              } : {
                backgroundColor: `${theme.accentColor}10`,
                borderColor: `${theme.accentColor}40`,
                color: theme.textColorCode
              }}
            >
              ○ By Video Duration
            </button>
          </div>
        </div>
      </div>

      {scriptLengthType === "word_count" ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-mono uppercase tracking-widest block font-extrabold" style={{ color: theme.textColorCode }}>
              Target Word Volume
            </label>
            <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg glass-card border" style={{ borderColor: `${theme.accentColor}40`, color: theme.textColorCode }}>{wordCount} words</span>
          </div>
          
          {/* Pill buttons for presets */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-1.5">
            {[50, 300, 1500, 10000, 20000].map((preset) => (
              <button
                key={preset}
                onClick={() => handleWordPreset(preset)}
                className={`glass-button py-1.5 text-[10px] font-mono transition-all duration-300 border cursor-pointer ${
                  wordCount === preset
                    ? "rounded-[17px] font-extrabold shadow-md"
                    : "hover:opacity-100 opacity-70 rounded-xl"
                } hover:scale-105 active:scale-95`}
                style={wordCount === preset ? {
                  backgroundColor: theme.accentColor,
                  color: "#ffffff",
                  borderColor: theme.accentColor
                } : {
                  backgroundColor: `${theme.accentColor}10`,
                  borderColor: `${theme.accentColor}40`,
                  color: theme.textColorCode
                }}
              >
                {preset >= 1000 ? `${preset / 1000}k` : preset} words
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <input
              id="input-words-custom"
              type="number"
              min="10"
              max="20000"
              value={wordCount || ""}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                setWordCount(isNaN(parsed) ? 0 : Math.min(20000, Math.max(0, parsed)));
              }}
              onBlur={() => setWordCount((prev) => Math.min(20000, Math.max(10, prev || 50)))}
              className="glass-input w-full rounded-xl py-2 px-4 text-xs font-mono transition-all duration-300 focus:outline-none"
              style={{
                backgroundColor: theme.inputBg,
                borderColor: theme.isLight ? "#E2E5EB" : "transparent",
                color: theme.textColorCode
              }}
              placeholder="Custom word length (e.g. 50)..."
            />
            <span className="text-[10px] opacity-60 font-mono block" style={{ color: theme.textColorCode }}>
              Volume is adjustable from 10 to 20,000 words (strictly enforced).
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-mono uppercase tracking-widest block font-extrabold" style={{ color: theme.textColorCode }}>
              Video Duration (Minutes)
            </label>
            <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg glass-card border" style={{ borderColor: `${theme.accentColor}40`, color: theme.textColorCode }}>~{Math.round(videoDuration * 145)} words</span>
          </div>

          <div className="space-y-1">
            <input
              id="input-duration"
              type="number"
              min="1"
              max="120"
              value={videoDuration}
              onChange={(e) => setVideoDuration(Math.max(1, parseInt(e.target.value) || 1))}
              className="glass-input w-full rounded-xl py-2.5 px-4 text-xs font-mono transition-all duration-300 focus:outline-none"
              style={{
                backgroundColor: theme.inputBg,
                borderColor: theme.isLight ? "#E2E5EB" : "transparent",
                color: theme.textColorCode
              }}
              placeholder="e.g., 15"
            />
            <span className="text-[10px] opacity-60 font-mono block" style={{ color: theme.textColorCode }}>
              Converts to words at approximately 140–150 words per minute.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
