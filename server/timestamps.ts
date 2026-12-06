/** Exact timing helpers for YouTube chapters: the model gets real anchor times instead of guessing them. */

/** "10:00", "1:05:30", "90s", "12 min" or "7" (minutes) -> seconds. Returns 0 when it cannot be understood. */
export function parseDurationToSeconds(raw: unknown): number {
  const text = String(raw ?? "").trim().toLowerCase();
  if (!text) return 0;
  const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (clock) {
    return clock[3] !== undefined
      ? Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3])
      : Number(clock[1]) * 60 + Number(clock[2]);
  }
  const num = /^(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?)?$/.exec(text);
  if (!num) return 0;
  const v = Number(num[1]);
  const unit = num[2] || "m";
  if (unit.startsWith("s")) return Math.round(v);
  if (unit.startsWith("h")) return Math.round(v * 3600);
  return Math.round(v * 60);
}

export function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/**
 * Picks `count` evenly spaced chapter times and the transcript sentence spoken at that moment
 * (position in the text is mapped to position in the video).
 */
export function buildTimestampAnchors(transcript: string, duration: unknown, count = 8): Array<{ time: string; text: string }> {
  const total = parseDurationToSeconds(duration);
  const sentences = transcript.replace(/\r/g, "").split(/(?<=[.!?؟۔।…])\s+|\n+/u).map((x) => x.trim()).filter(Boolean);
  if (total <= 0 || sentences.length === 0) return [];
  const n = Math.max(2, Math.min(count, sentences.length, Math.max(2, Math.floor(total / 20))));
  const totalChars = sentences.reduce((a, x) => a + x.length, 0) || 1;
  const starts: number[] = [];
  let acc = 0;
  for (const x of sentences) {
    starts.push(acc / totalChars);
    acc += x.length;
  }
  const out: Array<{ time: string; text: string }> = [];
  for (let i = 0; i < n; i++) {
    const frac = i / n;
    let idx = 0;
    while (idx + 1 < starts.length && starts[idx + 1] <= frac) idx++;
    out.push({ time: formatClock(Math.min(total - 1, Math.round(frac * total))), text: sentences[idx].slice(0, 110) });
  }
  return out;
}

export function timestampDirective(transcript: string, duration: unknown): string {
  const total = parseDurationToSeconds(duration);
  if (total <= 0) return "";
  const anchors = buildTimestampAnchors(transcript, duration);
  const lines = anchors.map((a) => `${a.time} - around: "${a.text}"`).join("\n");
  return `\nEXACT TIMING (calculated, do not invent other times): the video is ${formatClock(total)} long. The first chapter MUST be 0:00, times must increase, and none may reach ${formatClock(total)} or later. Use these calculated anchor times for the chapters (write a short chapter title for each; you may drop at most two if they are too similar):\n${lines}\n`;
}
