import React from "react";
import type { getThemeConfig } from "../lib/themeConfig";

interface VoicePersonaCardProps {
  panelShadow: any;
  setVoicePersona: React.Dispatch<React.SetStateAction<"female" | "male">>;
  theme: ReturnType<typeof getThemeConfig>;
  voicePersona: "female" | "male";
}

export const VoicePersonaCard: React.FC<VoicePersonaCardProps> = ({ panelShadow, setVoicePersona, theme, voicePersona }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-3 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <label className="text-xs font-mono uppercase tracking-widest block font-extrabold" style={{ color: theme.textColorCode }}>
        Voice Persona (Speaker)
      </label>
      <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl glass-card border" style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}50` }}>
        <button
          id="btn-voice-female"
          onClick={() => setVoicePersona("female")}
          className={`glass-button py-2 px-4 font-display text-xs transition-all duration-300 flex items-center justify-center gap-2 border ${
            voicePersona === "female"
              ? "rounded-[17px] font-extrabold shadow-lg scale-100"
              : "bg-transparent border-transparent hover:opacity-100 opacity-70 rounded-xl font-bold"
          } hover:scale-102 active:scale-95`}
          style={voicePersona === "female" ? { backgroundColor: theme.accentColor, color: "#ffffff", borderColor: theme.accentColor } : { color: theme.textColorCode }}
        >
          <span className={`h-2.5 w-2.5 rounded-full ${voicePersona === "female" ? "bg-black" : "bg-purple-400"}`} />
          FEMALE
        </button>
        <button
          id="btn-voice-male"
          onClick={() => setVoicePersona("male")}
          className={`glass-button py-2 px-4 font-display text-xs transition-all duration-300 flex items-center justify-center gap-2 border ${
            voicePersona === "male"
              ? "rounded-[17px] font-extrabold shadow-lg scale-100"
              : "bg-transparent border-transparent hover:opacity-100 opacity-70 rounded-xl font-bold"
          } hover:scale-102 active:scale-95`}
          style={voicePersona === "male" ? { backgroundColor: theme.accentColor, color: "#ffffff", borderColor: theme.accentColor } : { color: theme.textColorCode }}
        >
          <span className={`h-2.5 w-2.5 rounded-full ${voicePersona === "male" ? "bg-black" : "bg-sky-400"}`} />
          MALE
        </button>
      </div>
    </div>
  );
};
