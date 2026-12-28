/** Ctrl/⌘+K command menu. Local only: no account, no network. */
import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Command, filterCommands } from "../lib/commands";

export const OPEN_PALETTE_EVENT = "open-command-palette";

export function CommandPalette({ commands, light }: { commands: Command[]; light: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const returnTo = useRef<HTMLElement | null>(null);
  const found = filterCommands(commands, query);

  const show = () => {
    returnTo.current = document.activeElement as HTMLElement | null;
    setQuery("");
    setIndex(0);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    returnTo.current?.focus();
  };
  const choose = (c?: Command) => {
    if (!c) return;
    close();
    c.run();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, show);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && found.length) setIndex((index + step + found.length) % found.length);
    else if (e.key === "Enter") choose(found[index]);
    else if (e.key === "Escape") close();
    else if (e.key !== "Tab") return; // Tab is held so focus stays in the menu
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 px-4 pt-[15vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onMouseDown={close}>
          <motion.div
            role="dialog" aria-modal="true" aria-label="Command menu"
            initial={{ y: -8, scale: 0.98 }} animate={{ y: 0, scale: 1 }} transition={{ duration: 0.15 }}
            onMouseDown={(e) => e.stopPropagation()}
            className={`w-full max-w-lg !p-0 overflow-hidden rounded-2xl border shadow-2xl ${light ? "bg-white text-[#111827] border-[#E2E5EB]" : "bg-[#181B23] text-[#E6E8EE] border-[#2A2F3A]"}`}
          >
            <input
              autoFocus value={query} onKeyDown={onKeyDown}
              onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
              role="combobox" aria-expanded="true" aria-controls="command-list" aria-label="Search commands"
              aria-activedescendant={found[index] ? `command-${found[index].id}` : undefined}
              placeholder="Type a command…" spellCheck={false} autoComplete="off"
              className="w-full bg-transparent px-5 py-4 text-base border-b"
            />
            <ul id="command-list" role="listbox" className="max-h-72 overflow-y-auto overscroll-contain p-2">
              {found.map((c, i) => (
                <li
                  key={c.id} id={`command-${c.id}`} role="option" aria-selected={i === index}
                  onMouseMove={() => setIndex(i)} onClick={() => choose(c)}
                  className={`cursor-pointer rounded-xl px-3 py-3 text-sm ${i === index ? "bg-[#4F46E5] text-white" : ""}`}
                >
                  {c.label}
                </li>
              ))}
            </ul>
            {!found.length && <p role="status" className="px-5 pb-4 text-sm">No matching command.</p>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
