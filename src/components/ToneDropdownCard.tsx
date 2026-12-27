import React from "react";
import { Sparkles, ChevronUp, ChevronDown, Search } from "lucide-react";
import { TUTORIAL_TONES } from "../lib/studioData";
import type { getThemeConfig } from "../lib/themeConfig";

interface ToneDropdownCardProps {
  isToneDropdownOpen: boolean;
  panelShadow: any;
  setIsToneDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setToneSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setTutorialTone: React.Dispatch<React.SetStateAction<string>>;
  theme: ReturnType<typeof getThemeConfig>;
  toneSearchQuery: string;
  tutorialTone: string;
}

export const ToneDropdownCard: React.FC<ToneDropdownCardProps> = ({ isToneDropdownOpen, panelShadow, setIsToneDropdownOpen, setToneSearchQuery, setTutorialTone, theme, toneSearchQuery, tutorialTone }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-mono uppercase tracking-widest flex items-center gap-1.5 font-extrabold" style={{ color: theme.textColorCode }}>
          <Sparkles className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
          Tutorial & Literature Tool (50+ Tones)
        </label>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-extrabold shadow-sm shrink-0 truncate max-w-[150px]" style={{ backgroundColor: `${theme.accentColor}25`, color: theme.textColorCode }}>
          {tutorialTone || "Select Tone"}
        </span>
      </div>

      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsToneDropdownOpen(!isToneDropdownOpen)}
        className="glass-input w-full rounded-xl py-2.5 px-4 text-xs font-mono cursor-pointer transition-all duration-300 flex items-center justify-between focus:outline-none border hover:border-white/40"
        style={{
          backgroundColor: theme.inputBg,
          borderColor: isToneDropdownOpen ? theme.accentColor : (theme.isLight ? "#E2E5EB" : "transparent"),
          color: theme.textColorCode
        }}
      >
        <span className="truncate pr-2 font-bold">{tutorialTone || "Select Tone / Vibe..."}</span>
        {isToneDropdownOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" style={{ color: theme.textColorCode }} />
        )}
      </button>

      {/* Expandable Dropdown with Real-Time Search */}
      {isToneDropdownOpen && (
        <div className="space-y-2.5 pt-2 border-t animate-fade-in" style={{ borderColor: `${theme.accentColor}25` }}>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5" style={{ color: theme.accentColor }} />
            <input
              type="text"
              placeholder="Search tone (e.g. Conversational, Storyteller, Hype, Poetic)..."
              value={toneSearchQuery}
              onChange={(e) => setToneSearchQuery(e.target.value)}
              className="glass-input w-full rounded-xl py-2 pl-9 pr-8 text-xs font-mono transition-all duration-300 focus:outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.isLight ? "#E2E5EB" : "transparent", color: theme.textColorCode }}
            />
            {toneSearchQuery && (
              <button
                type="button"
                onClick={() => setToneSearchQuery("")}
                className="absolute right-3 top-2.5 text-[10px] cursor-pointer font-bold"
                style={{ color: theme.textColorCode }}
              >
                Clear
              </button>
            )}
          </div>

          <div className="rounded-xl max-h-[180px] overflow-y-auto p-1.5 space-y-1 scrollbar-thin border glass-card" style={{ backgroundColor: theme.inputBg, borderColor: theme.accentColor }}>
            {TUTORIAL_TONES.filter(t =>
              t.toLowerCase().includes(toneSearchQuery.toLowerCase())
            ).map((toneItem) => {
              const isSelected = tutorialTone === toneItem;
              return (
                <button
                  key={toneItem}
                  type="button"
                  onClick={() => {
                    setTutorialTone(toneItem);
                    setIsToneDropdownOpen(false);
                  }}
                  className={`glass-button w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-mono transition-all flex items-center justify-between cursor-pointer border ${
                    isSelected
                      ? "font-extrabold shadow-md scale-[1.01]"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                  style={isSelected ? {
                    backgroundColor: `${theme.accentColor}25`,
                    borderColor: theme.accentColor,
                    color: theme.textColorCode
                  } : { color: theme.textColorCode }}
                >
                  <span className="truncate pr-2">{toneItem}</span>
                  {isSelected ? (
                    <span className="text-[9px] px-2 py-0.5 rounded-full font-bold shadow-sm shrink-0" style={{ backgroundColor: theme.accentColor, color: "#ffffff" }}>
                      ✓ Active
                    </span>
                  ) : (
                    <span className="text-[9px] opacity-60 shrink-0">Select</span>
                  )}
                </button>
              );
            })}
            {TUTORIAL_TONES.filter(t =>
              t.toLowerCase().includes(toneSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="text-[10px] text-gray-400 font-mono text-center py-4">
                No tones match "{toneSearchQuery}"
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
