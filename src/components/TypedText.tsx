import React, { useEffect } from "react";
import { useTypewriter } from "../lib/useTypewriter";

interface TypedTextProps {
  text: string;
  /** When true the text is revealed word by word; when false it is shown at once. */
  animate: boolean;
  /** Called once when the typing has caught up with the full text. */
  onDone?: () => void;
  caretColor?: string;
}

/** Word-by-word text reveal with a blinking caret while typing (Claude / ChatGPT style). */
export const TypedText: React.FC<TypedTextProps> = ({ text, animate, onDone, caretColor }) => {
  const { shown, typing } = useTypewriter(text, animate);

  useEffect(() => {
    if (animate && !typing && shown.length === text.length && text.length > 0) onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, typing, shown.length, text.length]);

  return (
    <>
      {shown}
      {typing && (
        <span
          aria-hidden="true"
          className="inline-block align-baseline ml-0.5 w-[2px] h-[1em] animate-pulse"
          style={{ backgroundColor: caretColor || "currentColor", verticalAlign: "text-bottom" }}
        />
      )}
    </>
  );
};
