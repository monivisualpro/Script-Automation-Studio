import React from "react";
import { Globe, ChevronUp, ChevronDown, Search } from "lucide-react";
import { TRANSFORMATION_LANGUAGES } from "../lib/studioData";
import type { getThemeConfig } from "../lib/themeConfig";

interface LanguageDropdownCardProps {
  isLangDropdownOpen: boolean;
  languageSearchQuery: string;
  panelShadow: any;
  setIsLangDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLanguageSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setTransformation: React.Dispatch<React.SetStateAction<string>>;
  theme: ReturnType<typeof getThemeConfig>;
  transformation: string;
}

export const LanguageDropdownCard: React.FC<LanguageDropdownCardProps> = ({ isLangDropdownOpen, languageSearchQuery, panelShadow, setIsLangDropdownOpen, setLanguageSearchQuery, setTransformation, theme, transformation }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-mono uppercase tracking-widest flex items-center gap-1.5 font-extrabold" style={{ color: theme.textColorCode }}>
          <Globe className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
          Transformation Option
        </label>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-extrabold shadow-sm shrink-0" style={{ backgroundColor: `${theme.accentColor}25`, color: theme.textColorCode }}>
          {TRANSFORMATION_LANGUAGES.find(l => l.id === transformation)?.name || "Language Selected"}
        </span>
      </div>

      {/* Dropdown Box Trigger */}
      <button
        type="button"
        onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
        className="glass-input w-full rounded-xl py-2.5 px-4 text-xs font-mono cursor-pointer transition-all duration-300 flex items-center justify-between focus:outline-none border hover:border-white/40"
        style={{
          backgroundColor: theme.inputBg,
          borderColor: isLangDropdownOpen ? theme.accentColor : (theme.isLight ? "#E2E5EB" : "transparent"),
          color: theme.textColorCode
        }}
      >
        <span className="truncate pr-2 font-bold">
          {TRANSFORMATION_LANGUAGES.find(l => l.id === transformation)?.label || "Select Language..."}
        </span>
        {isLangDropdownOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" style={{ color: theme.textColorCode }} />
        )}
      </button>

      {/* Expandable Tab / Dropdown with Search */}
      {isLangDropdownOpen && (
        <div className="space-y-2.5 pt-2 border-t animate-fade-in" style={{ borderColor: `${theme.accentColor}25` }}>
          {/* Search Box for Languages */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5" style={{ color: theme.accentColor }} />
            <input
              type="text"
              placeholder="Search language (e.g. English, Urdu, Spanish, Arabic)..."
              value={languageSearchQuery}
              onChange={(e) => setLanguageSearchQuery(e.target.value)}
              className="glass-input w-full rounded-xl py-2 pl-9 pr-8 text-xs font-mono transition-all duration-300 focus:outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.isLight ? "#E2E5EB" : "transparent", color: theme.textColorCode }}
            />
            {languageSearchQuery && (
              <button
                type="button"
                onClick={() => setLanguageSearchQuery("")}
                className="absolute right-3 top-2.5 text-[10px] cursor-pointer font-bold"
                style={{ color: theme.textColorCode }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Scrollable Filtered Language List */}
          <div className="rounded-xl max-h-[170px] overflow-y-auto p-1.5 space-y-1 scrollbar-thin border glass-card" style={{ backgroundColor: theme.inputBg, borderColor: theme.accentColor }}>
            {TRANSFORMATION_LANGUAGES.filter(lang =>
              lang.label.toLowerCase().includes(languageSearchQuery.toLowerCase()) ||
              lang.name.toLowerCase().includes(languageSearchQuery.toLowerCase()) ||
              lang.id.toLowerCase().includes(languageSearchQuery.toLowerCase())
            ).map((lang) => {
              const isSelected = transformation === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => {
                    setTransformation(lang.id);
                    setIsLangDropdownOpen(false);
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
                  <span className="truncate pr-2">{lang.label}</span>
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
            {TRANSFORMATION_LANGUAGES.filter(lang =>
              lang.label.toLowerCase().includes(languageSearchQuery.toLowerCase()) ||
              lang.name.toLowerCase().includes(languageSearchQuery.toLowerCase()) ||
              lang.id.toLowerCase().includes(languageSearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="text-[10px] text-gray-400 font-mono text-center py-4">
                No languages match "{languageSearchQuery}"
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
