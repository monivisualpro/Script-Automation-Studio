export interface Command { id: string; label: string; words?: string; run: () => void }
export function filterCommands(commands: Command[], query: string): Command[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return commands.filter((c) => terms.every((t) => `${c.label} ${c.words || ""}`.toLowerCase().includes(t)));
}

