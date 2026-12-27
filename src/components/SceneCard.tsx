import React from "react";
import { Copy, Download, Loader2, RefreshCw } from "lucide-react";
import { TypedText } from "./TypedText";
import type { getThemeConfig } from "../lib/themeConfig";

/** One scene of the storyboard (also the shape kept in the app state). */
export interface StoryboardScene {
  id: number;
  text: string;
  isEditing?: boolean;
  loading?: boolean;
  typing?: boolean;
  failed?: boolean;
}

interface SceneCardProps {
  scene: StoryboardScene;
  theme: ReturnType<typeof getThemeConfig>;
  promptLineCount: number;
  onCopy: (text: string) => void;
  onDownload: (id: number, text: string) => void;
  onRegenerate: (id: number) => void;
  onEdit: (id: number, text: string) => void;
  onTypingDone: (id: number) => void;
}

/** A single storyboard scene: header actions, the (typing / editable) prompt text and its states. */
export const SceneCard: React.FC<SceneCardProps> = ({ scene, theme, promptLineCount, onCopy, onDownload, onRegenerate, onEdit, onTypingDone }) => {
  return (
    <div
      className="glass-card p-4 rounded-xl border space-y-3 transition-all duration-300 relative group"
      style={{ backgroundColor: `${theme.accentColor}06`, borderColor: `${theme.accentColor}25` }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: `${theme.accentColor}20` }}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg border glass-card" style={{ backgroundColor: `${theme.accentColor}15`, borderColor: `${theme.accentColor}30`, color: theme.textColorCode }}>
            SCENE {scene.id}
          </span>
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border" style={{ backgroundColor: `${theme.accentColor}10`, borderColor: `${theme.accentColor}25`, color: theme.textColorCode }}>
            {scene.text ? scene.text.split("\n").filter(l => l.trim().length > 0).length : 0} Lines
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCopy(scene.text)}
            className="glass-button py-1 px-2 rounded-lg border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer hover:scale-105"
            style={{ backgroundColor: `${theme.accentColor}12`, borderColor: `${theme.accentColor}35`, color: theme.textColorCode }}
            title={`Copy Scene ${scene.id} prompt`}
          >
            <Copy className="h-3 w-3" /> Copy
          </button>
          <button
            type="button"
            onClick={() => onDownload(scene.id, scene.text)}
            className="glass-button py-1 px-2 rounded-lg border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer hover:scale-105"
            style={{ backgroundColor: `${theme.accentColor}12`, borderColor: `${theme.accentColor}35`, color: theme.textColorCode }}
            title={`Download Scene ${scene.id} .txt`}
          >
            <Download className="h-3 w-3" /> .txt
          </button>
          <button
            type="button"
            onClick={() => onRegenerate(scene.id)}
            disabled={scene.loading}
            className="glass-button py-1 px-2 rounded-lg border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer hover:scale-105"
            style={{ backgroundColor: `${theme.accentColor}18`, borderColor: theme.accentColor, color: theme.textColorCode }}
            title={`Regenerate Scene ${scene.id} with ${promptLineCount} lines`}
          >
            <RefreshCw className={`h-3 w-3 ${scene.loading ? "animate-spin" : ""}`} /> Regen
          </button>
        </div>
      </div>

      {scene.loading ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-2">
          <Loader2 className="h-7 w-7 animate-spin" style={{ color: theme.accentColor }} />
          <p className="text-[10px] font-mono text-gray-400">Regenerating Scene with {promptLineCount} Lines...</p>
        </div>
      ) : scene.typing && scene.text ? (
        <div
          className="glass-input w-full rounded-lg p-3 text-xs border leading-relaxed font-mono min-h-[220px] h-60 overflow-y-auto whitespace-pre-wrap"
          style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}40`, color: theme.textColorCode }}
        >
          <TypedText
            text={scene.text}
            animate
            caretColor={theme.accentColor}
            onDone={() => onTypingDone(scene.id)}
          />
        </div>
      ) : (
        <>
        {scene.failed && !scene.text && (
          <p className="text-[11px] font-mono font-bold text-red-400 mb-1.5" role="alert">
            This scene could not be written. Press Regen to try again.
          </p>
        )}
        <textarea
          value={scene.text}
          onChange={(e) => onEdit(scene.id, e.target.value)}
          className="glass-input w-full rounded-lg p-3 text-xs focus:outline-none border leading-relaxed font-mono min-h-[220px] h-60 resize-y whitespace-pre"
          style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}40`, color: theme.textColorCode }}
          placeholder={`Scene ${scene.id} detailed ${promptLineCount}-line cinematic prompt...`}
        />
        </>
      )}
    </div>
  );
};
