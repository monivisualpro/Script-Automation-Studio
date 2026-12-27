/** Duration -> number of shots (scenes). Pure helpers for the Shots Calculator. */

export const MAX_SCENES = 500;

export function computeCalculatedShots(mins: number, secs: number, shotSec: number) {
  const safeMins = Math.max(0, Number.isFinite(mins) ? mins : 0);
  const safeSecs = Math.min(59, Math.max(0, Number.isFinite(secs) ? secs : 0));
  const safeShot = Math.max(1, Number.isFinite(shotSec) ? shotSec : 1);
  const totalSeconds = safeMins * 60 + safeSecs;
  const totalShots = totalSeconds > 0 ? Math.max(1, Math.ceil(totalSeconds / safeShot)) : 0;
  return { safeMins, safeSecs, safeShot, totalSeconds, totalShots };
}

/** Turns the text boxes into clean numbers (empty or invalid text counts as 0 minutes / 0 seconds / 1 second per shot). */
export function parseCalcInputs(minsStr: string, secsStr: string, shotStr: string) {
  return {
    mins: Math.max(0, parseInt(minsStr, 10) || 0),
    secs: Math.min(59, Math.max(0, parseInt(secsStr, 10) || 0)),
    shot: Math.max(1, parseInt(shotStr, 10) || 1),
  };
}

/**
 * How many scenes to put into the SCENES box while the user is typing, or null to leave it alone.
 * Half-typed values are ignored: an empty shot time counts as 1 second and would jump to 500 scenes.
 */
export function scenesWhileTyping(minsStr: string, secsStr: string, shotStr: string): number | null {
  if (shotStr.trim() === "" || minsStr.trim() === "") return null;
  const { mins, secs, shot } = parseCalcInputs(minsStr, secsStr, shotStr);
  const { totalShots } = computeCalculatedShots(mins, secs, shot);
  return totalShots > 0 ? Math.min(MAX_SCENES, totalShots) : null;
}
