import React from "react";
import { Globe, ChevronUp, ChevronDown, Search } from "lucide-react";
import { ALL_COUNTRIES } from "../lib/studioData";
import type { getThemeConfig } from "../lib/themeConfig";

interface TargetRegionsCardProps {
  countrySearchQuery: string;
  isCountryDropdownOpen: boolean;
  panelShadow: any;
  selectedCountries: string[];
  setCountrySearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setIsCountryDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedCountries: React.Dispatch<React.SetStateAction<string[]>>;
  theme: ReturnType<typeof getThemeConfig>;
}

export const TargetRegionsCard: React.FC<TargetRegionsCardProps> = ({ countrySearchQuery, isCountryDropdownOpen, panelShadow, selectedCountries, setCountrySearchQuery, setIsCountryDropdownOpen, setSelectedCountries, theme }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-mono uppercase tracking-widest flex items-center gap-1.5 font-extrabold" style={{ color: theme.textColorCode }}>
          <Globe className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
          Target Regions / Countries
        </label>
        <span className="text-[10px] font-mono opacity-80 shrink-0 font-bold" style={{ color: theme.textColorCode }}>
          {selectedCountries.length} Selected
        </span>
      </div>

      {/* Dropdown Box Trigger */}
      <button
        type="button"
        onClick={() => setIsCountryDropdownOpen(!isCountryDropdownOpen)}
        className="glass-input w-full rounded-xl py-2.5 px-4 text-xs font-mono cursor-pointer transition-all duration-300 flex items-center justify-between focus:outline-none border hover:border-white/40"
        style={{
          backgroundColor: theme.inputBg,
          borderColor: isCountryDropdownOpen ? theme.accentColor : (theme.isLight ? "#E2E5EB" : "transparent"),
          color: theme.textColorCode
        }}
      >
        <span className="truncate pr-2 font-bold">
          {selectedCountries.length > 0
            ? `${selectedCountries.slice(0, 2).join(", ")}${selectedCountries.length > 2 ? ` (+${selectedCountries.length - 2} more)` : ""}`
            : "🌐 Global Audience (Select Countries...)"}
        </span>
        {isCountryDropdownOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" style={{ color: theme.textColorCode }} />
        )}
      </button>

      {/* Expandable Tab / Dropdown with Search */}
      {isCountryDropdownOpen && (
        <div className="space-y-2.5 pt-2 border-t animate-fade-in" style={{ borderColor: `${theme.accentColor}25` }}>
          {/* Search Option */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5" style={{ color: theme.accentColor }} />
            <input
              type="text"
              placeholder="Search countries (e.g. Pakistan, United States)..."
              value={countrySearchQuery}
              onChange={(e) => setCountrySearchQuery(e.target.value)}
              className="glass-input w-full rounded-xl py-2 pl-9 pr-8 text-xs font-mono transition-all duration-300 focus:outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.isLight ? "#E2E5EB" : "transparent", color: theme.textColorCode }}
            />
            {countrySearchQuery && (
              <button
                type="button"
                onClick={() => setCountrySearchQuery("")}
                className="absolute right-3 top-2.5 text-[10px] cursor-pointer font-bold"
                style={{ color: theme.textColorCode }}
              >
                Clear
              </button>
            )}
          </div>

          {/* List of Countries (Filtered) */}
          <div className="rounded-xl max-h-[160px] overflow-y-auto p-1.5 space-y-1 scrollbar-thin border glass-card" style={{ backgroundColor: theme.inputBg, borderColor: theme.accentColor }}>
            {ALL_COUNTRIES.filter(country =>
              country.toLowerCase().includes(countrySearchQuery.toLowerCase())
            ).map((country) => {
              const isSelected = selectedCountries.includes(country);
              const isPakistan = country.includes("Pakistan");
              return (
                <button
                  key={country}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setSelectedCountries(selectedCountries.filter(c => c !== country));
                    } else {
                      setSelectedCountries([...selectedCountries, country]);
                    }
                  }}
                  className={`glass-button w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-mono transition-all flex items-center justify-between cursor-pointer border ${
                    isSelected
                      ? "font-extrabold shadow-md scale-[1.01]"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                  style={isSelected ? {
                    backgroundColor: isPakistan ? "rgba(16, 185, 129, 0.2)" : `${theme.accentColor}25`,
                    borderColor: isPakistan ? "#10b981" : theme.accentColor,
                    color: isPakistan ? "#34d399" : theme.textColorCode
                  } : { color: theme.textColorCode }}
                >
                  <span className="flex items-center gap-1.5">
                    {country}
                    {isPakistan && <span className="text-[10px] px-1 py-0.2 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-500/40">🇵 monolithic</span>}
                  </span>
                  {isSelected ? (
                    <span className="text-[9px] px-2 py-0.5 rounded-full font-bold shadow-sm shrink-0" style={{ backgroundColor: isPakistan ? "#10b981" : theme.accentColor, color: "#ffffff" }}>
                      ✓ Added
                    </span>
                  ) : (
                    <span className="text-[9px] opacity-60 shrink-0">+ Add</span>
                  )}
                </button>
              );
            })}
            {ALL_COUNTRIES.filter(country =>
              country.toLowerCase().includes(countrySearchQuery.toLowerCase())
            ).length === 0 && (
              <div className="text-[10px] text-gray-500 font-mono text-center py-4">
                No countries match your search
              </div>
            )}
          </div>

          {/* Selected Countries Pills inside expanded tab */}
          {selectedCountries.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: `${theme.accentColor}20` }}>
              <span className="text-[9px] font-mono text-gray-400 uppercase tracking-wider block">
                Selected Regions ({selectedCountries.length}):
              </span>
              <div className="flex flex-wrap gap-1">
                {selectedCountries.map((country) => {
                  const isPakistan = country.includes("Pakistan");
                  return (
                    <span
                      key={country}
                      className="inline-flex items-center gap-1 text-[9px] font-mono px-2.5 py-1 rounded-full font-bold animate-fade-in glass-card shadow-md"
                      style={{
                        backgroundColor: isPakistan ? "#10b981" : theme.accentColor,
                        color: "#ffffff"
                      }}
                    >
                      {country}
                      <button
                        type="button"
                        onClick={() => setSelectedCountries(selectedCountries.filter(c => c !== country))}
                        className="hover:bg-black/30 text-white rounded-full w-3.5 h-3.5 flex items-center justify-center font-black cursor-pointer text-[9px]"
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Done Button */}
          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={() => setIsCountryDropdownOpen(false)}
              className="text-[10px] font-mono font-bold px-3 py-1 rounded-lg border transition-all cursor-pointer hover:scale-105"
              style={{ backgroundColor: `${theme.accentColor}20`, borderColor: theme.accentColor, color: theme.textColorCode }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Always show small selected pills summary when collapsed */}
      {!isCountryDropdownOpen && selectedCountries.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1">
          {selectedCountries.map((country) => {
            const isPakistan = country.includes("Pakistan");
            return (
              <span
                key={country}
                className="inline-flex items-center gap-1 text-[9px] font-mono px-2.5 py-0.5 rounded-full font-bold glass-card"
                style={{
                  backgroundColor: isPakistan ? "#10b981" : `${theme.accentColor}20`,
                  borderColor: isPakistan ? "#10b981" : theme.accentColor,
                  color: isPakistan ? "#ffffff" : theme.textColorCode
                }}
              >
                {country}
                <button
                  type="button"
                  onClick={() => setSelectedCountries(selectedCountries.filter(c => c !== country))}
                  className="hover:bg-black/30 text-current rounded-full w-3 h-3 flex items-center justify-center font-black cursor-pointer text-[9px]"
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
