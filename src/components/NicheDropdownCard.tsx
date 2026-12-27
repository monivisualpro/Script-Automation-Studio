import React from "react";
import { TrendingUp, ChevronUp, ChevronDown, Search } from "lucide-react";
import { CATEGORIES } from "../lib/studioData";
import type { getThemeConfig } from "../lib/themeConfig";

interface NicheDropdownCardProps {
  isNicheDropdownOpen: boolean;
  nicheSearchQuery: string;
  panelShadow: any;
  setIsNicheDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNicheSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setTopicNiche: any;
  theme: ReturnType<typeof getThemeConfig>;
  topicNiche: any;
}

export const NicheDropdownCard: React.FC<NicheDropdownCardProps> = ({ isNicheDropdownOpen, nicheSearchQuery, panelShadow, setIsNicheDropdownOpen, setNicheSearchQuery, setTopicNiche, theme, topicNiche }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-mono uppercase tracking-widest flex items-center gap-1.5 font-extrabold" style={{ color: theme.textColorCode }}>
          <TrendingUp className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
          Domain (50+ SEO Niches)
        </label>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-extrabold shadow-sm shrink-0" style={{ backgroundColor: `${theme.accentColor}25`, color: theme.textColorCode }}>
          {topicNiche || "Select Domain"}
        </span>
      </div>

      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsNicheDropdownOpen(!isNicheDropdownOpen)}
        className="glass-input w-full rounded-xl py-2.5 px-4 text-xs font-mono cursor-pointer transition-all duration-300 flex items-center justify-between focus:outline-none border hover:border-white/40"
        style={{
          backgroundColor: theme.inputBg,
          borderColor: isNicheDropdownOpen ? theme.accentColor : (theme.isLight ? "#E2E5EB" : "transparent"),
          color: theme.textColorCode
        }}
      >
        <span className="truncate pr-2 font-bold">{topicNiche || "None (Auto by Topic)"}</span>
        {isNicheDropdownOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" style={{ color: theme.textColorCode }} />
        )}
      </button>
      {topicNiche === "None (Auto by Topic)" && (
        <p className="text-[10px] font-mono opacity-80 leading-snug" style={{ color: theme.textColorCode }}>
          Auto mode active: Domain &amp; visual context will automatically adapt to your Topic / Script.
        </p>
      )}

      {/* Expandable Dropdown with Real-Time Search */}
      {isNicheDropdownOpen && (
        <div className="space-y-2.5 pt-2 border-t animate-fade-in" style={{ borderColor: `${theme.accentColor}25` }}>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5" style={{ color: theme.accentColor }} />
            <input
              type="text"
              placeholder="Search domain (e.g. AI, Cyber, Finance, CAD, History)..."
              value={nicheSearchQuery}
              onChange={(e) => setNicheSearchQuery(e.target.value)}
              className="glass-input w-full rounded-xl py-2 pl-9 pr-8 text-xs font-mono transition-all duration-300 focus:outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.isLight ? "#E2E5EB" : "transparent", color: theme.textColorCode }}
            />
            {nicheSearchQuery && (
              <button
                type="button"
                onClick={() => setNicheSearchQuery("")}
                className="absolute right-3 top-2.5 text-[10px] cursor-pointer font-bold"
                style={{ color: theme.textColorCode }}
              >
                Clear
              </button>
            )}
          </div>

          <div className="rounded-xl max-h-[180px] overflow-y-auto p-1.5 space-y-1 scrollbar-thin border glass-card" style={{ backgroundColor: theme.inputBg, borderColor: theme.accentColor }}>
            {CATEGORIES.filter(cat =>
              cat.toLowerCase().includes(nicheSearchQuery.toLowerCase())
            ).map((cat) => {
              const isSelected = topicNiche === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setTopicNiche(cat);
                    setIsNicheDropdownOpen(false);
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
                  <span className="truncate pr-2">{cat}</span>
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
            {CATEGORIES.filter(cat =>
              cat.toLowerCase().includes(nicheSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="text-[10px] text-gray-400 font-mono text-center py-4">
                No domains match "{nicheSearchQuery}"
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
