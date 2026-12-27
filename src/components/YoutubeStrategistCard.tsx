import React from "react";
import { Sparkle } from "lucide-react";
import type { getThemeConfig } from "../lib/themeConfig";

interface YoutubeStrategistCardProps {
  panelShadow: any;
  scrollToSection: (...args: any[]) => any;
  setToggleDescription: React.Dispatch<React.SetStateAction<boolean>>;
  setToggleHashtags: React.Dispatch<React.SetStateAction<boolean>>;
  setToggleTags: React.Dispatch<React.SetStateAction<boolean>>;
  setToggleTimestamps: React.Dispatch<React.SetStateAction<boolean>>;
  setToggleTitle: React.Dispatch<React.SetStateAction<boolean>>;
  setYtVideoDuration: React.Dispatch<React.SetStateAction<string>>;
  theme: ReturnType<typeof getThemeConfig>;
  toggleDescription: boolean;
  toggleHashtags: boolean;
  toggleTags: boolean;
  toggleTimestamps: boolean;
  toggleTitle: boolean;
  ytVideoDuration: string;
}

export const YoutubeStrategistCard: React.FC<YoutubeStrategistCardProps> = ({ panelShadow, scrollToSection, setToggleDescription, setToggleHashtags, setToggleTags, setToggleTimestamps, setToggleTitle, setYtVideoDuration, theme, toggleDescription, toggleHashtags, toggleTags, toggleTimestamps, toggleTitle, ytVideoDuration }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-4 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="border-b pb-2 flex items-center justify-between" style={{ borderColor: `${theme.accentColor}30` }}>
        <span className="text-xs font-mono uppercase tracking-wider block font-extrabold" style={{ color: theme.textColorCode }}>
          YouTube and social media growth strategist
        </span>
        <Sparkle className="h-4 w-4 animate-spin" style={{ animationDuration: '8s', color: theme.accentColor }} />
      </div>

      <p className="text-[10px] opacity-80 font-mono leading-relaxed" style={{ color: theme.textColorCode }}>
        Toggle metadata elements to include in the CTR generation stream. Click elements to scroll to their output blocks.
      </p>

      <div className="space-y-2.5">
        {/* Toggle Title */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => scrollToSection("ctr-section-title")}
            className="text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 font-sans hover:opacity-80"
            style={{ color: theme.textColorCode }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} />
            Title Option
          </button>
          <button
            onClick={() => setToggleTitle(!toggleTitle)}
            className="glass-button w-10 h-5.5 rounded-xl p-0.5 transition-all duration-300 cursor-pointer border"
            style={{ backgroundColor: toggleTitle ? theme.accentColor : "rgba(120,120,120,0.2)", borderColor: toggleTitle ? theme.accentColor : "transparent" }}
          >
            <div className="w-4 h-4 rounded-xl shadow-md transition-all duration-300 transform"
              style={{
                backgroundColor: theme.isLight && toggleTitle ? "#ffffff" : "#000000",
                transform: toggleTitle ? "translateX(1.125rem)" : "translateX(0)"
              }}
            />
          </button>
        </div>

        {/* Toggle Description */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => scrollToSection("ctr-section-description")}
            className="text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 font-sans hover:opacity-80"
            style={{ color: theme.textColorCode }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} />
            SEO Description
          </button>
          <button
            onClick={() => setToggleDescription(!toggleDescription)}
            className="glass-button w-10 h-5.5 rounded-xl p-0.5 transition-all duration-300 cursor-pointer border"
            style={{ backgroundColor: toggleDescription ? theme.accentColor : "rgba(120,120,120,0.2)", borderColor: toggleDescription ? theme.accentColor : "transparent" }}
          >
            <div className="w-4 h-4 rounded-xl shadow-md transition-all duration-300 transform"
              style={{
                backgroundColor: theme.isLight && toggleDescription ? "#ffffff" : "#000000",
                transform: toggleDescription ? "translateX(1.125rem)" : "translateX(0)"
              }}
            />
          </button>
        </div>

        {/* Toggle Timestamps */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => scrollToSection("ctr-section-timestamps")}
            className="text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 font-sans hover:opacity-80"
            style={{ color: theme.textColorCode }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} />
            Chronological Timestamps
          </button>
          <button
            onClick={() => setToggleTimestamps(!toggleTimestamps)}
            className="glass-button w-10 h-5.5 rounded-xl p-0.5 transition-all duration-300 cursor-pointer border"
            style={{ backgroundColor: toggleTimestamps ? theme.accentColor : "rgba(120,120,120,0.2)", borderColor: toggleTimestamps ? theme.accentColor : "transparent" }}
          >
            <div className="w-4 h-4 rounded-xl shadow-md transition-all duration-300 transform"
              style={{
                backgroundColor: theme.isLight && toggleTimestamps ? "#ffffff" : "#000000",
                transform: toggleTimestamps ? "translateX(1.125rem)" : "translateX(0)"
              }}
            />
          </button>
        </div>

        {/* Video Duration Input for Timestamps */}
        {toggleTimestamps && (
          <div className="pl-4 py-1 border-l space-y-1" style={{ borderColor: `${theme.accentColor}30` }}>
            <label className="text-[9px] font-mono opacity-80 block" style={{ color: theme.textColorCode }}>TIME ESTIMATOR (DURATION):</label>
            <input
              type="text"
              value={ytVideoDuration}
              onChange={(e) => setYtVideoDuration(e.target.value)}
              placeholder="e.g. 10:00 or 15:30"
              className="glass-input w-full rounded-lg py-1 px-2.5 text-xs font-mono focus:outline-none"
              style={{
                backgroundColor: theme.inputBg,
                borderColor: theme.isLight ? "#E2E5EB" : "transparent",
                color: theme.textColorCode
              }}
            />
          </div>
        )}

        {/* Toggle Hashtags */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => scrollToSection("ctr-section-hashtags")}
            className="text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 font-sans hover:opacity-80"
            style={{ color: theme.textColorCode }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} />
            Hashtags
          </button>
          <button
            onClick={() => setToggleHashtags(!toggleHashtags)}
            className="glass-button w-10 h-5.5 rounded-xl p-0.5 transition-all duration-300 cursor-pointer border"
            style={{ backgroundColor: toggleHashtags ? theme.accentColor : "rgba(120,120,120,0.2)", borderColor: toggleHashtags ? theme.accentColor : "transparent" }}
          >
            <div className="w-4 h-4 rounded-xl shadow-md transition-all duration-300 transform"
              style={{
                backgroundColor: theme.isLight && toggleHashtags ? "#ffffff" : "#000000",
                transform: toggleHashtags ? "translateX(1.125rem)" : "translateX(0)"
              }}
            />
          </button>
        </div>

        {/* Toggle Tags */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => scrollToSection("ctr-section-tags")}
            className="text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 font-sans hover:opacity-80"
            style={{ color: theme.textColorCode }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} />
            SEO Keywords Tags
          </button>
          <button
            onClick={() => setToggleTags(!toggleTags)}
            className="glass-button w-10 h-5.5 rounded-xl p-0.5 transition-all duration-300 cursor-pointer border"
            style={{ backgroundColor: toggleTags ? theme.accentColor : "rgba(120,120,120,0.2)", borderColor: toggleTags ? theme.accentColor : "transparent" }}
          >
            <div className="w-4 h-4 rounded-xl shadow-md transition-all duration-300 transform"
              style={{
                backgroundColor: theme.isLight && toggleTags ? "#ffffff" : "#000000",
                transform: toggleTags ? "translateX(1.125rem)" : "translateX(0)"
              }}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
