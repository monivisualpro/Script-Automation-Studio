/** Export helpers for the storyboard: CSV (Excel / Google Sheets), JSON, and SRT (subtitle timeline for editors). */

export interface ExportScene {
  id: number;
  text: string;
}

/** 83.5 -> "00:01:23,500" (SRT time format). */
export function formatSrtTime(totalSeconds: number): string {
  const ms = Math.max(0, Math.round(totalSeconds * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

/** 83 -> "1:23" (short label for CSV). */
export function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function timing(index: number, secondsPerScene: number) {
  const start = index * secondsPerScene;
  return { start, end: start + secondsPerScene };
}

/** UTF-8 with BOM so Excel shows Urdu / Hindi / accents correctly. Scenes without text (failed) are skipped. */
export function scenesToCsv(scenes: ExportScene[], secondsPerScene: number): string {
  const rows = ["scene,start,end,prompt"];
  scenes.forEach((s, i) => {
    if (!s.text.trim()) return;
    const t = timing(i, secondsPerScene);
    rows.push([String(s.id), formatClock(t.start), formatClock(t.end), csvCell(s.text.trim())].join(","));
  });
  return "\uFEFF" + rows.join("\r\n") + "\r\n";
}

export function scenesToJson(scenes: ExportScene[], secondsPerScene: number): string {
  const out = scenes
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.text.trim())
    .map(({ s, i }) => {
      const t = timing(i, secondsPerScene);
      return { scene: s.id, start: formatClock(t.start), end: formatClock(t.end), startSeconds: t.start, endSeconds: t.end, prompt: s.text.trim() };
    });
  return JSON.stringify(out, null, 2);
}

export function scenesToSrt(scenes: ExportScene[], secondsPerScene: number): string {
  const blocks: string[] = [];
  let n = 1;
  scenes.forEach((s, i) => {
    const text = s.text.trim();
    if (!text) return;
    const t = timing(i, secondsPerScene);
    // SRT players dislike blank lines inside a cue
    const body = text.split(/\r?\n/).filter((l) => l.trim()).join("\n");
    blocks.push(`${n++}\n${formatSrtTime(t.start)} --> ${formatSrtTime(t.end)}\nScene ${s.id}: ${body}`);
  });
  return blocks.join("\n\n") + (blocks.length ? "\n" : "");
}

export function downloadTextFile(fileName: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
