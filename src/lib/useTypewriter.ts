import { useEffect, useRef, useState } from "react";
import { commonPrefixLength, nextWordEnd, wordsPerTick } from "./typewriter";

/**
 * Reveals `text` word by word, like Claude / ChatGPT. The text may keep growing (live streaming) or be replaced
 * (the server's final cleaned version): the shown part then continues from the longest common prefix.
 * With `animate` false the full text is returned immediately (used for saved/old content).
 * `typing` is true while the shown part is still behind the full text.
 */
export function useTypewriter(text: string, animate: boolean): { shown: string; typing: boolean } {
  const [len, setLen] = useState<number>(animate ? 0 : text.length);
  const textRef = useRef(text);
  const lenRef = useRef(len);
  const shownRef = useRef(animate ? "" : text);
  textRef.current = text;

  useEffect(() => {
    if (animate) return;
    lenRef.current = text.length;
    shownRef.current = text;
    setLen(text.length);
  }, [animate, text]);

  useEffect(() => {
    if (!animate) return;
    const id = setInterval(() => {
      const full = textRef.current;
      let cur = lenRef.current;
      if (!full.startsWith(shownRef.current)) {
        cur = commonPrefixLength(full, shownRef.current);
      }
      if (cur > full.length) cur = full.length;
      if (cur < full.length) {
        cur = nextWordEnd(full, cur, wordsPerTick(full.length - cur));
      }
      if (cur !== lenRef.current || !full.startsWith(shownRef.current)) {
        lenRef.current = cur;
        shownRef.current = full.slice(0, cur);
        setLen(cur);
      }
    }, 30);
    return () => clearInterval(id);
  }, [animate]);

  const safeLen = Math.min(len, text.length);
  const shown = animate && !text.startsWith(shownRef.current) ? text.slice(0, commonPrefixLength(text, shownRef.current)) : text.slice(0, safeLen);
  return { shown, typing: animate && shown.length < text.length };
}
