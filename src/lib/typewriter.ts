/** Pure helpers for the word-by-word typing effect (kept separate from React so they can be unit tested). */

/** Index just after the end of the `words`-th next word, starting at `from`. Returns text.length when text runs out. */
export function nextWordEnd(text: string, from: number, words: number): number {
  const re = /\s*\S+/y;
  let pos = Math.max(0, from);
  for (let i = 0; i < Math.max(1, words); i++) {
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m) return text.length;
    pos = re.lastIndex;
  }
  // include trailing whitespace/newlines so line breaks appear together with the previous word
  const tail = /^[ \t]*\n?/.exec(text.slice(pos));
  return pos + (tail ? tail[0].length : 0);
}

export function commonPrefixLength(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

/** How many words to reveal per tick: one at a time normally, faster when a big backlog has built up. */
export function wordsPerTick(backlogChars: number): number {
  const backlogWords = backlogChars / 6;
  return Math.max(1, Math.min(60, Math.ceil(backlogWords / 35)));
}
