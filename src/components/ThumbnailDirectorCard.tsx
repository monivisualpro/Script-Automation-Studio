import React from "react";
import { Globe, ChevronUp, ChevronDown, Search } from "lucide-react";
import { TRANSFORMATION_LANGUAGES, CATEGORIES } from "../lib/studioData";
import type { getThemeConfig } from "../lib/themeConfig";

interface ThumbnailDirectorCardProps {
  bgType: "preset" | "custom_solid" | "custom_gradient";
  customBgGrad1: string;
  customBgGrad2: string;
  customBgSolid: string;
  customTextCol1: string;
  customTextCol2: string;
  isThumbLangDropdownOpen: boolean;
  panelShadow: any;
  setBgType: React.Dispatch<React.SetStateAction<"preset" | "custom_solid" | "custom_gradient">>;
  setCustomBgGrad1: React.Dispatch<React.SetStateAction<string>>;
  setCustomBgGrad2: React.Dispatch<React.SetStateAction<string>>;
  setCustomBgSolid: React.Dispatch<React.SetStateAction<string>>;
  setCustomTextCol1: React.Dispatch<React.SetStateAction<string>>;
  setCustomTextCol2: React.Dispatch<React.SetStateAction<string>>;
  setIsThumbLangDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setTextType: React.Dispatch<React.SetStateAction<"preset" | "custom">>;
  setThumbBgColor: React.Dispatch<React.SetStateAction<string>>;
  setThumbHeadline: React.Dispatch<React.SetStateAction<string>>;
  setThumbLangSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setThumbSmallTagline: React.Dispatch<React.SetStateAction<string>>;
  setThumbTextColor: React.Dispatch<React.SetStateAction<string>>;
  setThumbTransformation: React.Dispatch<React.SetStateAction<string>>;
  setTopicNiche: any;
  textType: "preset" | "custom";
  theme: ReturnType<typeof getThemeConfig>;
  thumbBgColor: string;
  thumbHeadline: string;
  thumbLangSearchQuery: string;
  thumbSmallTagline: string;
  thumbTextColor: string;
  thumbTransformation: string;
  topicNiche: any;
}

export const ThumbnailDirectorCard: React.FC<ThumbnailDirectorCardProps> = ({ bgType, customBgGrad1, customBgGrad2, customBgSolid, customTextCol1, customTextCol2, isThumbLangDropdownOpen, panelShadow, setBgType, setCustomBgGrad1, setCustomBgGrad2, setCustomBgSolid, setCustomTextCol1, setCustomTextCol2, setIsThumbLangDropdownOpen, setTextType, setThumbBgColor, setThumbHeadline, setThumbLangSearchQuery, setThumbSmallTagline, setThumbTextColor, setThumbTransformation, setTopicNiche, textType, theme, thumbBgColor, thumbHeadline, thumbLangSearchQuery, thumbSmallTagline, thumbTextColor, thumbTransformation, topicNiche }) => {
  return (
    <div className="glass-card p-4 rounded-2xl backdrop-blur-none space-y-4 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
      <div className="border-b pb-2 flex items-center justify-between" style={{ borderColor: `${theme.accentColor}30` }}>
        <span className="text-xs font-mono uppercase tracking-wider block font-extrabold" style={{ color: theme.textColorCode }}>
          thumbnail director & Tagline
        </span>
      </div>

      {/* Transformation Option Language Searchable Dropdown */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-mono uppercase tracking-widest flex items-center gap-1.5 font-extrabold" style={{ color: theme.textColorCode }}>
            <Globe className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
            Transformation Option
          </label>
          <span className="text-[9px] font-mono px-2 py-0.5 rounded-full font-extrabold shadow-sm shrink-0 truncate max-w-[130px]" style={{ backgroundColor: `${theme.accentColor}25`, color: theme.textColorCode }}>
            {TRANSFORMATION_LANGUAGES.find(l => l.id === thumbTransformation)?.name || "Language"}
          </span>
        </div>

        {/* Dropdown Trigger Button */}
        <button
          type="button"
          onClick={() => setIsThumbLangDropdownOpen(!isThumbLangDropdownOpen)}
          className="glass-input w-full rounded-xl py-2 px-3 text-xs font-mono cursor-pointer transition-all duration-300 flex items-center justify-between focus:outline-none border hover:border-white/40"
          style={{
            backgroundColor: theme.inputBg,
            borderColor: isThumbLangDropdownOpen ? theme.accentColor : `${theme.accentColor}40`,
            color: theme.textColorCode
          }}
        >
          <span className="truncate pr-2 font-bold text-left">
            {TRANSFORMATION_LANGUAGES.find(l => l.id === thumbTransformation)?.label || "Select Language..."}
          </span>
          {isThumbLangDropdownOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 opacity-70" style={{ color: theme.textColorCode }} />
          )}
        </button>

        {/* Expandable Searchable Dropdown Menu */}
        {isThumbLangDropdownOpen && (
          <div className="space-y-2 pt-2 border-t animate-fade-in" style={{ borderColor: `${theme.accentColor}25` }}>
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5" style={{ color: theme.accentColor }} />
              <input
                type="text"
                placeholder="Search language (e.g. English, Urdu, Hindi, Arabic)..."
                value={thumbLangSearchQuery}
                onChange={(e) => setThumbLangSearchQuery(e.target.value)}
                className="glass-input w-full rounded-xl py-1.5 pl-8 pr-7 text-xs font-mono transition-all duration-300 focus:outline-none"
                style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}30`, color: theme.textColorCode }}
              />
              {thumbLangSearchQuery && (
                <button
                  type="button"
                  onClick={() => setThumbLangSearchQuery("")}
                  className="absolute right-2.5 top-2 text-[10px] cursor-pointer font-bold"
                  style={{ color: theme.textColorCode }}
                >
                  Clear
                </button>
              )}
            </div>

            {/* Scrollable Language List */}
            <div className="rounded-xl max-h-[160px] overflow-y-auto p-1.5 space-y-1 scrollbar-thin border glass-card" style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}40` }}>
              {TRANSFORMATION_LANGUAGES.filter(lang =>
                lang.label.toLowerCase().includes(thumbLangSearchQuery.toLowerCase()) ||
                lang.name.toLowerCase().includes(thumbLangSearchQuery.toLowerCase()) ||
                lang.id.toLowerCase().includes(thumbLangSearchQuery.toLowerCase())
              ).map((lang) => {
                const isSelected = thumbTransformation === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      setThumbTransformation(lang.id);
                      setIsThumbLangDropdownOpen(false);
                    }}
                    className={`glass-button w-full text-left px-2 py-1.5 rounded-xl text-xs font-mono transition-all flex items-center justify-between cursor-pointer border ${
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
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold shadow-sm shrink-0" style={{ backgroundColor: theme.accentColor, color: "#ffffff" }}>
                        ✓ Active
                      </span>
                    ) : (
                      <span className="text-[9px] opacity-60 shrink-0">Select</span>
                    )}
                  </button>
                );
              })}
              {TRANSFORMATION_LANGUAGES.filter(lang =>
                lang.label.toLowerCase().includes(thumbLangSearchQuery.toLowerCase()) ||
                lang.name.toLowerCase().includes(thumbLangSearchQuery.toLowerCase()) ||
                lang.id.toLowerCase().includes(thumbLangSearchQuery.toLowerCase())
              ).length === 0 && (
                <div className="text-[10px] text-gray-400 font-mono text-center py-3">
                  No languages match "{thumbLangSearchQuery}"
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Niche dropdown synced with Domain */}
      <div className="space-y-1">
        <label className="text-[10px] font-mono uppercase tracking-widest block opacity-75" style={{ color: theme.textColorCode }}>
          Target Niche (Synced)
        </label>
        <select
          value={topicNiche}
          onChange={(e) => setTopicNiche(e.target.value)}
          className="glass-input w-full rounded-xl py-1.5 px-3 text-xs font-mono cursor-pointer focus:outline-none"
          style={{
            backgroundColor: theme.inputBg,
            borderColor: theme.isLight ? "#DDE1E8" : "transparent",
            color: theme.textColorCode
          }}
        >
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat} style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>{cat}</option>
          ))}
        </select>
      </div>

      {/* Optional Headline input */}
      <div className="space-y-1">
        <label className="text-[10px] font-mono uppercase tracking-widest block opacity-75" style={{ color: theme.textColorCode }}>
          Prompt text Headline (Optional)
        </label>
        <input
          type="text"
          value={thumbHeadline}
          onChange={(e) => setThumbHeadline(e.target.value)}
          placeholder="e.g. SECRET REVEALED"
          className="glass-input w-full rounded-xl py-1.5 px-3 text-xs font-mono focus:outline-none"
          style={{
            backgroundColor: theme.inputBg,
            borderColor: theme.isLight ? "#DDE1E8" : "transparent",
            color: theme.textColorCode
          }}
        />
      </div>

      {/* Optional Small Tagline input */}
      <div className="space-y-1">
        <label className="text-[10px] font-mono uppercase tracking-widest block opacity-75" style={{ color: theme.textColorCode }}>
          Prompt Small Tagline (Optional)
        </label>
        <input
          type="text"
          value={thumbSmallTagline}
          onChange={(e) => setThumbSmallTagline(e.target.value)}
          placeholder="e.g. 99% of people miss this"
          className="glass-input w-full rounded-xl py-1.5 px-3 text-xs font-mono focus:outline-none"
          style={{
            backgroundColor: theme.inputBg,
            borderColor: theme.isLight ? "#DDE1E8" : "transparent",
            color: theme.textColorCode
          }}
        />
      </div>

      {/* Background Color tab/label */}
      <div className="space-y-2 border-t pt-3" style={{ borderColor: `${theme.accentColor}30` }}>
        <label className="text-[10px] font-mono uppercase tracking-widest block font-extrabold" style={{ color: theme.textColorCode }}>
          🎨 Thumbnail Background Color & Gradient
        </label>
        
        {/* Background Selector Type Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}20` }}>
          {(["preset", "custom_solid", "custom_gradient"] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setBgType(type)}
              className={`glass-button py-1.5 px-1.5 text-[9px] font-mono font-extrabold transition-all duration-300 rounded-xl cursor-pointer border ${
                bgType === type ? "shadow-md scale-100" : "border-transparent opacity-70"
              }`}
              style={bgType === type ? {
                backgroundColor: theme.accentColor,
                color: "#ffffff",
                borderColor: theme.accentColor
              } : {
                color: theme.textColorCode
              }}
            >
              {type === "preset" ? "PRESET" : type === "custom_solid" ? "SOLID" : "GRADIENT"}
            </button>
          ))}
        </div>

        {/* Render corresponding inputs based on bgType */}
        {bgType === "preset" && (
          <select
            value={thumbBgColor}
            onChange={(e) => setThumbBgColor(e.target.value)}
            className="glass-input w-full rounded-xl py-1.5 px-3 text-xs font-mono cursor-pointer focus:outline-none"
            style={{
              backgroundColor: theme.inputBg,
              borderColor: theme.accentColor,
              borderWidth: "1px",
              borderStyle: "solid",
              color: theme.textColorCode
            }}
          >
            <option value="Dark Green & Black" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>Dark Green & Black</option>
            <option value="Neon Green & Deep Charcoal" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>Neon Green & Deep Charcoal</option>
            <option value="Neon Blue & Dark Purple" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>Neon Blue & Dark Purple</option>
            <option value="Sunset Orange & Crimson" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>Sunset Orange & Crimson</option>
            <option value="Neon Red & Charcoal" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>Neon Red & Charcoal</option>
          </select>
        )}

        {bgType === "custom_solid" && (
          <div className="flex items-center gap-3 p-2 rounded-xl border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}25` }}>
            <div className="relative w-8 h-8 rounded-lg overflow-hidden shrink-0 border" style={{ borderColor: `${theme.accentColor}40` }}>
              <input
                type="color"
                value={customBgSolid}
                onChange={(e) => setCustomBgSolid(e.target.value)}
                className="absolute inset-0 w-full h-full scale-150 cursor-pointer border-0 p-0 bg-transparent"
              />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[8px] font-mono uppercase tracking-wider block opacity-70" style={{ color: theme.textColorCode }}>Background Color</span>
              <span className="text-xs font-mono font-bold" style={{ color: theme.textColorCode }}>{customBgSolid}</span>
            </div>
          </div>
        )}

        {bgType === "custom_gradient" && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 p-1.5 rounded-xl border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}25` }}>
                <input
                  type="color"
                  value={customBgGrad1}
                  onChange={(e) => setCustomBgGrad1(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer p-0 border-0 bg-transparent shrink-0"
                />
                <div className="overflow-hidden">
                  <span className="text-[8px] font-mono block truncate opacity-70" style={{ color: theme.textColorCode }}>Color A</span>
                  <span className="text-[9px] font-mono font-semibold block" style={{ color: theme.textColorCode }}>{customBgGrad1}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 p-1.5 rounded-xl border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}25` }}>
                <input
                  type="color"
                  value={customBgGrad2}
                  onChange={(e) => setCustomBgGrad2(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer p-0 border-0 bg-transparent shrink-0"
                />
                <div className="overflow-hidden">
                  <span className="text-[8px] font-mono block truncate opacity-70" style={{ color: theme.textColorCode }}>Color B</span>
                  <span className="text-[9px] font-mono font-semibold block" style={{ color: theme.textColorCode }}>{customBgGrad2}</span>
                </div>
              </div>
            </div>
            
            {/* Live preview gradient bar */}
            <div
              className="h-5 rounded-lg border shadow-inner"
              style={{
                background: `linear-gradient(to right, ${customBgGrad1}, ${customBgGrad2})`,
                borderColor: `${theme.accentColor}30`
              }}
              title="Live Gradient Preview"
            />
          </div>
        )}
      </div>

      {/* Text Color tab/label */}
      <div className="space-y-2 border-t pt-3" style={{ borderColor: `${theme.accentColor}30` }}>
        <label className="text-[10px] font-mono uppercase tracking-widest block font-extrabold" style={{ color: theme.textColorCode }}>
          ✍️ Thumbnail Text Color Overlay
        </label>
        
        {/* Text Selector Type Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}20` }}>
          {(["preset", "custom"] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTextType(type)}
              className={`glass-button py-1.5 px-1.5 text-[9px] font-mono font-extrabold transition-all duration-300 rounded-xl cursor-pointer border ${
                textType === type ? "shadow-md scale-100" : "border-transparent opacity-70"
              }`}
              style={textType === type ? {
                backgroundColor: theme.accentColor,
                color: "#ffffff",
                borderColor: theme.accentColor
              } : {
                color: theme.textColorCode
              }}
            >
              {type === "preset" ? "PRESETS" : "CUSTOM COLOR"}
            </button>
          ))}
        </div>

        {textType === "preset" && (
          <div className="grid grid-cols-2 gap-2">
            {[
              { name: "Neon Green (#00FF01) & White", label: "Neon Green/White" },
              { name: "Golden Yellow (#FFD700) & White", label: "Gold Yellow/White" }
            ].map((item) => (
              <button
                key={item.name}
                onClick={() => setThumbTextColor(item.name)}
                className={`py-1 px-1.5 text-[9px] font-mono border text-center cursor-pointer transition-all`}
                style={thumbTextColor === item.name ? {
                  backgroundColor: theme.accentColor,
                  color: "#ffffff",
                  borderColor: theme.accentColor,
                  borderRadius: "17px",
                  fontWeight: "bold"
                } : {
                  backgroundColor: `${theme.accentColor}08`,
                  borderColor: `${theme.accentColor}20`,
                  color: theme.textColorCode,
                  borderRadius: "12px",
                  opacity: 0.75
                }}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {textType === "custom" && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 p-1.5 rounded-xl border" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}20` }}>
                <input
                  type="color"
                  value={customTextCol1}
                  onChange={(e) => setCustomTextCol1(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer p-0 border-0 bg-transparent shrink-0"
                />
                <div className="overflow-hidden">
                  <span className="text-[8px] font-mono block truncate opacity-70" style={{ color: theme.textColorCode }}>Primary Text</span>
                  <span className="text-[9px] font-mono font-semibold block" style={{ color: theme.textColorCode }}>{customTextCol1}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 p-1.5 rounded-xl border" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}20` }}>
                <input
                  type="color"
                  value={customTextCol2}
                  onChange={(e) => setCustomTextCol2(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer p-0 border-0 bg-transparent shrink-0"
                />
                <div className="overflow-hidden">
                  <span className="text-[8px] font-mono block truncate opacity-70" style={{ color: theme.textColorCode }}>Accent/Shadow</span>
                  <span className="text-[9px] font-mono font-semibold block" style={{ color: theme.textColorCode }}>{customTextCol2}</span>
                </div>
              </div>
            </div>
            
            {/* Custom Color Palette Swatches */}
            <div className="space-y-1 pt-1.5">
              <span className="text-[8px] font-mono uppercase tracking-wider block opacity-75" style={{ color: theme.textColorCode }}>
                Quick Custom Palette Swatches:
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { primary: "#00E5FF", accent: "#FFFFFF", label: "Blue Highlight & White" },
                  { primary: "#00FF01", accent: "#E5E7EB", label: "Neon Green & Silver" },
                  { primary: "#FFD700", accent: "#F3F4F6", label: "Golden Yellow & Light Grey" },
                  { primary: "#FF5722", accent: "#FEF3C7", label: "Sunset Orange & Cream" },
                  { primary: "#FF2E93", accent: "#F9FAFB", label: "Electric Pink & Cool White" },
                  { primary: "#A855F7", accent: "#FFFFFF", label: "Vivid Purple & Pure White" }
                ].map((swatch, idx) => {
                  const isSelected = customTextCol1 === swatch.primary && customTextCol2 === swatch.accent;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCustomTextCol1(swatch.primary);
                        setCustomTextCol2(swatch.accent);
                      }}
                      className="p-1 rounded border transition-all text-left flex items-center gap-1.5 cursor-pointer text-[8px] font-mono"
                      style={isSelected ? {
                        borderColor: theme.accentColor,
                        backgroundColor: `${theme.accentColor}12`,
                        color: theme.textColorCode
                      } : {
                        borderColor: `${theme.accentColor}15`,
                        color: theme.textColorCode,
                        opacity: 0.75
                      }}
                    >
                      <span className="flex gap-0.5 shrink-0">
                        <span style={{ backgroundColor: swatch.primary }} className="w-2.5 h-2.5 rounded-full border border-black/35" />
                        <span style={{ backgroundColor: swatch.accent }} className="w-2.5 h-2.5 rounded-full border border-black/35" />
                      </span>
                      <span className="truncate">{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
 
            {/* Live Preview Text Overlay */}
            <div className="py-1.5 px-3 rounded-lg border text-center" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}20` }}>
              <span className="text-[8px] font-mono block mb-1 opacity-70" style={{ color: theme.textColorCode }}>Live Text Color Contrast Preview:</span>
              <span style={{ color: customTextCol1 }} className="text-xs font-black">Main Headline (Primary Blue/Highlight)</span>
              {" "}
              <span style={{ color: customTextCol2 }} className="text-[10px] font-medium">Tagline (Accent/Secondary)</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
