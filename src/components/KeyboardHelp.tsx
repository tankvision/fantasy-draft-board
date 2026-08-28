"use client";

import { useState } from "react";

import { TEAM_SIGNAL_STYLES } from "@/lib/ui";

const SHORTCUTS: [string, string][] = [
  ["/", "Find any player (drafted too)"],
  ["↑ / ↓", "Move selection"],
  ["Enter", "Draft selected player"],
  ["q", "Queue / unqueue selected"],
  ["u", "Undo last change"],
  ["Esc", "Close search / leave a box"],
];

// Board markers worth explaining. The rookie ring and the team-context badges
// are new enough that they need a key.
const LEGEND: { badge: string; cls: string; desc: string }[] = [
  {
    badge: "R",
    cls: "bg-indigo-500 text-white",
    desc: "Rookie (indigo ring on photo)",
  },
  {
    badge: TEAM_SIGNAL_STYLES.run.label,
    cls: TEAM_SIGNAL_STYLES.run.cls,
    desc: "Projected more run-heavy",
  },
  {
    badge: TEAM_SIGNAL_STYLES.pass.label,
    cls: TEAM_SIGNAL_STYLES.pass.cls,
    desc: "Projected more pass-heavy",
  },
  {
    badge: TEAM_SIGNAL_STYLES.rookieQb.label,
    cls: TEAM_SIGNAL_STYLES.rookieQb.cls,
    desc: "Rookie starting QB",
  },
  {
    badge: TEAM_SIGNAL_STYLES.newQb.label,
    cls: TEAM_SIGNAL_STYLES.newQb.cls,
    desc: "New starting QB",
  },
  { badge: "🔗", cls: "bg-teal-100 text-teal-700", desc: "Handcuff to your RB" },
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
          <div className="absolute right-0 z-20 mt-1 max-h-[70vh] w-64 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-2 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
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

            <p className="mb-1 mt-3 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Board key
            </p>
            <ul className="flex flex-col gap-0.5">
              {LEGEND.map(({ badge, cls, desc }) => (
                <li
                  key={badge}
                  className="flex items-center justify-between gap-2 px-1 py-0.5 text-sm"
                >
                  <span className="text-zinc-600 dark:text-zinc-300">
                    {desc}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1 text-[10px] font-bold ${cls}`}
                  >
                    {badge}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
