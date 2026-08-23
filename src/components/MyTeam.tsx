"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { assignStarters, byeConflicts, findHandcuffs } from "@/lib/roster";
import PlayerAvatar from "@/components/PlayerAvatar";

export default function MyTeam() {
  const { settings, picks, players, draftedIds, openPeek } = useDraft();

  const byId = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.id, p);
    return m;
  }, [players]);

  const myTeamIndex = settings.myTeamSlot - 1;

  const myPlayers = useMemo(
    () =>
      picks
        .filter((p) => p.teamIndex === myTeamIndex)
        .map((p) => byId.get(p.playerId))
        .filter((p): p is Player => Boolean(p)),
    [picks, myTeamIndex, byId],
  );

  const { all, starters, needs } = useMemo(
    () => assignStarters(myPlayers, settings.roster),
    [myPlayers, settings.roster],
  );

  const conflicts = useMemo(() => byeConflicts(starters), [starters]);
  const handcuffs = useMemo(
    () => findHandcuffs(myPlayers, players, draftedIds),
    [myPlayers, players, draftedIds],
  );

  return (
    <section className="flex flex-col rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-zinc-200 p-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          My Team
          <span className="ml-2 text-xs font-normal text-zinc-400">
            Slot {settings.myTeamSlot} · {myPlayers.length} picks
          </span>
        </h2>
      </div>

      <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
        <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-zinc-400">
          Still needed
        </p>
        {needs.length === 0 ? (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            Starting lineup full ✓
          </p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {needs.map((n) => (
              <span
                key={n.type}
                className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {n.type} ×{n.count}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bye-week conflicts */}
      {conflicts.length > 0 && (
        <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-zinc-400">
            Bye conflicts
          </p>
          <div className="flex flex-col gap-1">
            {conflicts.map((c) => (
              <div
                key={c.week}
                className={`rounded-md px-2 py-1 text-xs ${
                  c.severity === "high"
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                }`}
              >
                ⚠ Wk {c.week}: {c.players.length} starters —{" "}
                {c.players
                  .map((p) => `${p.name.split(" ").slice(-1)[0]} (${p.position})`)
                  .join(", ")}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Handcuffs for rostered RBs */}
      {handcuffs.length > 0 && (
        <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-zinc-400">
            Handcuffs
          </p>
          <div className="flex flex-col gap-1">
            {handcuffs.map((h) => (
              <div
                key={h.starter.id}
                className="flex items-center gap-1.5 text-xs"
              >
                <span className="shrink-0 text-zinc-400">
                  {h.starter.name.split(" ").slice(-1)[0]} →
                </span>
                <button
                  onClick={() => openPeek(h.handcuff.id)}
                  className="min-w-0 truncate font-medium text-zinc-700 hover:underline dark:text-zinc-200"
                >
                  {h.handcuff.name}
                </button>
                <span
                  className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold ${
                    h.available
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-zinc-200 text-zinc-500 dark:bg-zinc-800"
                  }`}
                >
                  {h.available ? "available" : "taken"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1 p-2">
        {all.map((slot, i) => {
          const style = slot.player
            ? POSITION_STYLES[slot.player.position]
            : null;
          return (
            <div
              key={`${slot.label}-${i}`}
              className="flex items-center gap-2 rounded px-2 py-1.5 text-sm odd:bg-zinc-50 dark:odd:bg-zinc-950/40"
            >
              <span className="w-14 shrink-0 text-xs font-semibold uppercase text-zinc-400">
                {slot.label}
              </span>
              {slot.player ? (
                <button
                  onClick={() => openPeek(slot.player!.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded text-left transition active:scale-[0.98]"
                  title={`Details for ${slot.player.name}`}
                >
                  <PlayerAvatar player={slot.player} size={22} />
                  <span
                    className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold ${style!.badge}`}
                  >
                    {slot.player.position}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-zinc-800 dark:text-zinc-200">
                    {slot.player.name}
                  </span>
                  <span className="shrink-0 text-xs text-zinc-400">
                    {slot.player.team}
                  </span>
                </button>
              ) : (
                <span className="flex-1 text-xs italic text-zinc-400">empty</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
