"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { nextPickForTeam } from "@/lib/snake";
import { survivalProbability } from "@/lib/projection";

export default function Queue() {
  const {
    queue,
    players,
    draftedIds,
    settings,
    currentPick,
    draftFromQueue,
    toggleQueue,
    moveQueue,
  } = useDraft();

  const byId = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.id, p);
    return m;
  }, [players]);

  const myNextPick = nextPickForTeam(
    settings.myTeamSlot - 1,
    settings.teams,
    currentPick,
  );

  const rows = queue
    .filter((id) => !draftedIds.has(id))
    .map((id) => byId.get(id))
    .filter((p): p is Player => Boolean(p));

  return (
    <section className="flex flex-col rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-zinc-200 p-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          My Queue
          <span className="ml-2 text-xs font-normal text-zinc-400">
            {rows.length}
          </span>
        </h2>
        <button
          onClick={draftFromQueue}
          disabled={rows.length === 0}
          className="rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          title="Draft the top queued player"
        >
          Draft top
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="p-3 text-xs text-zinc-400">
          Star players (☆ or press <kbd>q</kbd>) to build a target list.
        </p>
      ) : (
        <ul className="flex flex-col p-1.5">
          {rows.map((p, i) => {
            const style = POSITION_STYLES[p.position];
            const survival = Math.round(
              survivalProbability(p, myNextPick) * 100,
            );
            return (
              <li
                key={p.id}
                className="flex items-center gap-1.5 rounded px-1.5 py-1 text-sm odd:bg-zinc-50 dark:odd:bg-zinc-950/40"
              >
                <span className="flex flex-col">
                  <button
                    onClick={() => moveQueue(p.id, -1)}
                    disabled={i === 0}
                    className="text-[9px] leading-none text-zinc-400 hover:text-zinc-700 disabled:opacity-30 dark:hover:text-zinc-200"
                  >
                    ▲
                  </button>
                  <button
                    onClick={() => moveQueue(p.id, 1)}
                    disabled={i === rows.length - 1}
                    className="text-[9px] leading-none text-zinc-400 hover:text-zinc-700 disabled:opacity-30 dark:hover:text-zinc-200"
                  >
                    ▼
                  </button>
                </span>
                <span
                  className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold ${style.badge}`}
                >
                  {p.position}
                </span>
                <span className="min-w-0 flex-1 truncate text-zinc-800 dark:text-zinc-200">
                  {p.name}
                </span>
                <span
                  className="shrink-0 text-[11px] tabular-nums text-zinc-400"
                  title="Chance still available at your next pick"
                >
                  {survival}%
                </span>
                <button
                  onClick={() => toggleQueue(p.id)}
                  className="shrink-0 rounded px-1 text-xs text-zinc-300 hover:text-rose-500 dark:text-zinc-600"
                  title="Remove from queue"
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
