import React from "react";
import type { getThemeConfig } from "../lib/themeConfig";

interface GreetingsPrefixCardProps {
  greetingsPrefix: string;
  handleGreetingsPreset: (...args: any[]) => any;
  panelShadow: any;
  setGreetingsPrefix: React.Dispatch<React.SetStateAction<string>>;
  theme: ReturnType<typeof getThemeConfig>;
}

export const GreetingsPrefixCard: React.FC<GreetingsPrefixCardProps> = ({ greetingsPrefix, handleGreetingsPreset, panelShadow, setGreetingsPrefix, theme }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="flex justify-between items-center">
        <label className="text-xs font-mono uppercase tracking-widest block font-extrabold" style={{ color: theme.textColorCode }}>
          Greeting
        </label>
        <span className="text-[10px] font-mono uppercase tracking-wider block opacity-85" style={{ color: theme.textColorCode }}>
          Prefix
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {["Asslamoalaikum", "Adaab", "Namaste", "Greetings", "Welcome", "None"].map((p) => (
          <button
            key={p}
            onClick={() => handleGreetingsPreset(p)}
            className={`glass-button py-1.5 px-2 text-[9px] font-mono transition-all duration-300 border truncate cursor-pointer ${
              greetingsPrefix === p
                ? "rounded-[17px] font-extrabold shadow-md"
                : "hover:opacity-100 opacity-70 rounded-xl"
            } hover:scale-102 active:scale-95`}
            title={p}
            style={greetingsPrefix === p ? {
              backgroundColor: theme.accentColor,
              color: "#ffffff",
              borderColor: theme.accentColor
            } : {
              backgroundColor: `${theme.accentColor}10`,
              borderColor: `${theme.accentColor}40`,
              color: theme.textColorCode
            }}
          >
            {p}
          </button>
        ))}
      </div>
      <input
        id="input-greeting-custom"
        type="text"
        value={greetingsPrefix}
        onChange={(e) => setGreetingsPrefix(e.target.value)}
        className="glass-input w-full rounded-xl py-2 px-4 text-xs font-mono transition-all duration-300 focus:outline-none"
        style={{
          backgroundColor: theme.inputBg,
          borderColor: theme.isLight ? "#E2E5EB" : "transparent",
          color: theme.textColorCode
        }}
        placeholder="Custom greeting prefix..."
      />
    </div>
  );
};
