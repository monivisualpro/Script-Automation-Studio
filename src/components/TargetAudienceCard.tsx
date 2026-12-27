import React from "react";
import { TARGET_AUDIENCES } from "../lib/studioData";
import { User, ChevronUp, ChevronDown } from "lucide-react";
import type { getThemeConfig } from "../lib/themeConfig";

interface TargetAudienceCardProps {
  isAudienceDropdownOpen: boolean;
  panelShadow: any;
  setIsAudienceDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setTargetAudience: any;
  targetAudience: any;
  theme: ReturnType<typeof getThemeConfig>;
}

export const TargetAudienceCard: React.FC<TargetAudienceCardProps> = ({ isAudienceDropdownOpen, panelShadow, setIsAudienceDropdownOpen, setTargetAudience, targetAudience, theme }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      {(() => {
        const activeAudienceObj = TARGET_AUDIENCES.find((a) => a.id === targetAudience) || TARGET_AUDIENCES[0];
        return (
          <>
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-mono uppercase tracking-widest flex items-center gap-1.5 font-extrabold" style={{ color: theme.textColorCode }}>
                <User className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
                Target Audience
              </label>
              <span
                className="text-[10px] font-mono px-2.5 py-0.5 rounded-full font-extrabold shadow-sm shrink-0"
                style={{ backgroundColor: `${theme.accentColor}25`, color: theme.textColorCode }}
              >
                {activeAudienceObj.badge}
              </span>
            </div>

            {/* Custom Dropdown Trigger Button */}
            <button
              id="select-audience"
              type="button"
              onClick={() => setIsAudienceDropdownOpen(!isAudienceDropdownOpen)}
              className="glass-input w-full rounded-xl py-2.5 px-3.5 text-xs font-mono cursor-pointer transition-all duration-300 flex items-center justify-between focus:outline-none border hover:border-white/40"
              style={{
                backgroundColor: theme.inputBg,
                borderColor: isAudienceDropdownOpen ? theme.accentColor : (theme.isLight ? "#E2E5EB" : "transparent"),
                color: theme.textColorCode
              }}
            >
              <div className="flex flex-col items-start text-left pr-2 overflow-hidden">
                <span className="truncate font-bold w-full">{activeAudienceObj.shortTitle}</span>
                <span className="text-[10px] opacity-70 truncate w-full mt-0.5">{activeAudienceObj.styleSummary}</span>
              </div>
              {isAudienceDropdownOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 opacity-70" style={{ color: theme.textColorCode }} />
              )}
            </button>

            {/* Expandable 8-Tier Audience Dropdown List */}
            {isAudienceDropdownOpen && (
              <div className="space-y-2 pt-2 border-t animate-fade-in" style={{ borderColor: `${theme.accentColor}25` }}>
                <div className="rounded-xl max-h-[240px] overflow-y-auto p-1.5 space-y-1.5 scrollbar-thin border glass-card" style={{ backgroundColor: theme.inputBg, borderColor: theme.accentColor }}>
                  {TARGET_AUDIENCES.map((aud) => {
                    const isSelected = targetAudience === aud.id;
                    return (
                      <button
                        key={aud.id}
                        type="button"
                        onClick={() => {
                          setTargetAudience(aud.id);
                          setIsAudienceDropdownOpen(false);
                        }}
                        className={`glass-button w-full text-left px-3 py-2 rounded-xl text-xs font-mono transition-all flex items-start justify-between gap-2 cursor-pointer border ${
                          isSelected
                            ? "font-extrabold shadow-md scale-[1.01]"
                            : "border-transparent opacity-85 hover:opacity-100"
                        }`}
                        style={isSelected ? {
                          backgroundColor: `${theme.accentColor}25`,
                          borderColor: theme.accentColor,
                          color: theme.textColorCode
                        } : { color: theme.textColorCode }}
                      >
                        <div className="space-y-0.5 pr-1 min-w-0">
                          <div className="font-bold truncate">{aud.label}</div>
                          <div className="text-[10px] opacity-75 leading-snug">{aud.styleSummary}</div>
                        </div>
                        <span
                          className="text-[9px] px-2 py-0.5 rounded-full font-bold shadow-sm shrink-0 mt-0.5"
                          style={isSelected ? {
                            backgroundColor: theme.accentColor,
                            color: "#ffffff"
                          } : {
                            backgroundColor: `${theme.accentColor}15`,
                            color: theme.textColorCode
                          }}
                        >
                          {isSelected ? `✓ ${aud.badge}` : aud.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        );
      })()}
    </div>
  );
};
