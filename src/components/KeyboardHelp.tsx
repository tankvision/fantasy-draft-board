"use client";

import { useState } from "react";

const SHORTCUTS: [string, string][] = [
  ["/", "Focus search"],
  ["↑ / ↓", "Move selection"],
  ["Enter", "Draft selected player"],
  ["q", "Queue / unqueue selected"],
  ["u", "Undo last pick"],
  ["Esc", "Leave search box"],
];

export default function KeyboardHelp() {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="rounded-md bg-zinc-200 px-2.5 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        title="Keyboard shortcuts"
      >
        ⌨
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-20 mt-1 w-56 rounded-lg border border-zinc-200 bg-white p-2 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
            <p className="mb-1 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Keyboard shortcuts
            </p>
            <ul className="flex flex-col gap-0.5">
              {SHORTCUTS.map(([key, desc]) => (
                <li
                  key={key}
                  className="flex items-center justify-between px-1 py-0.5 text-sm"
                >
                  <span className="text-zinc-600 dark:text-zinc-300">
                    {desc}
                  </span>
                  <kbd className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {key}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
