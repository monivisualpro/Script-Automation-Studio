import React from "react";
import type { getThemeConfig } from "../lib/themeConfig";

interface CustomHookCardProps {
  customHook: string;
  includeHooksBodyConclusion: boolean;
  panelShadow: any;
  setCustomHook: React.Dispatch<React.SetStateAction<string>>;
  setIncludeHooksBodyConclusion: React.Dispatch<React.SetStateAction<boolean>>;
  theme: ReturnType<typeof getThemeConfig>;
}

export const CustomHookCard: React.FC<CustomHookCardProps> = ({ customHook, includeHooksBodyConclusion, panelShadow, setCustomHook, setIncludeHooksBodyConclusion, theme }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-mono uppercase tracking-widest block font-extrabold" style={{ color: theme.textColorCode }}>
            Custom Hook Input
          </label>
          {!includeHooksBodyConclusion && (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border opacity-75" style={{ borderColor: `${theme.accentColor}40`, color: theme.textColorCode }}>
              OFF
            </span>
          )}
        </div>
        <input
          id="input-custom-hook"
          type="text"
          value={customHook}
          onChange={(e) => setCustomHook(e.target.value)}
          disabled={!includeHooksBodyConclusion}
          className="glass-input w-full rounded-xl py-2 px-4 text-xs font-mono transition-all duration-300 focus:outline-none disabled:opacity-45"
          style={{
            backgroundColor: theme.inputBg,
            borderColor: theme.isLight ? "#E2E5EB" : "transparent",
            color: theme.textColorCode
          }}
          placeholder="e.g. What do you know?..."
        />
        {!includeHooksBodyConclusion && (
          <span className="text-[10px] opacity-65 font-mono block" style={{ color: theme.textColorCode }}>
            Hooks disabled while toggle below is OFF.
          </span>
        )}
      </div>

      <div className="flex items-center justify-between pt-2.5 border-t" style={{ borderColor: `${theme.accentColor}30` }}>
        <div className="space-y-0.5 pr-2">
          <span className="text-xs font-semibold block font-extrabold" style={{ color: theme.textColorCode }}>
            Include Hooks, Body &amp; Conclusion
          </span>
          <span className="text-[10px] opacity-65 font-mono block" style={{ color: theme.textColorCode }}>
            {includeHooksBodyConclusion ? "ON · Hook → Body → Conclusion structure" : "OFF · Continuous body narration only"}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={includeHooksBodyConclusion}
          id="toggle-hooks-structure"
          onClick={() => setIncludeHooksBodyConclusion((prev) => !prev)}
          className="glass-button w-12 h-6 rounded-xl p-1 transition-all duration-300 hover:scale-105 border cursor-pointer shrink-0 flex items-center"
          style={{
            backgroundColor: includeHooksBodyConclusion ? theme.accentColor : "rgba(120,120,120,0.28)",
            borderColor: includeHooksBodyConclusion ? theme.accentColor : "rgba(120,120,120,0.45)"
          }}
          title={includeHooksBodyConclusion ? "Disable Hooks, Body & Conclusion" : "Enable Hooks, Body & Conclusion"}
        >
          <div
            className={`w-4 h-4 rounded-xl shadow-md transition-all duration-300 transform ${
              includeHooksBodyConclusion ? "translate-x-5" : "translate-x-0"
            }`}
            style={{ backgroundColor: "#ffffff" }}
          />
        </button>
      </div>

      {/* Added line at the bottom of the "Custom Hook Input" */}
      <div className="border-t pt-1 mt-2" style={{ borderColor: `${theme.accentColor}30` }} />
    </div>
  );
};
