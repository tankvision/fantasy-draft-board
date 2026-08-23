"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { teamOnClock } from "@/lib/snake";
import PlayerAvatar from "@/components/PlayerAvatar";

export default function DraftGrid() {
  const { settings, picks, players, currentPick, openPeek } = useDraft();
  const { teams, roster, myTeamSlot } = settings;

  const byId = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.id, p);
    return m;
  }, [players]);

  // pickNumber -> player, for O(1) cell lookup.
  const pickMap = useMemo(() => {
    const m = new Map<number, Player | undefined>();
    for (const pick of picks) m.set(pick.pickNumber, byId.get(pick.playerId));
    return m;
  }, [picks, byId]);

  const totalRosterSpots =
    roster.QB +
    roster.RB +
    roster.WR +
    roster.TE +
    roster.FLEX +
    roster.K +
    roster.DEF +
    roster.BENCH;

  const rounds = Math.max(
    totalRosterSpots,
    Math.ceil(currentPick / teams),
  );

  return (
    <section className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Draft Board
          <span className="ml-2 text-xs font-normal text-zinc-400">
            all {teams} teams
          </span>
        </h2>
      </div>
      <div className="overflow-x-auto p-2">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-white p-1 text-zinc-400 dark:bg-zinc-900">
                Rd
              </th>
              {Array.from({ length: teams }, (_, t) => (
                <th
                  key={t}
                  className={`min-w-[110px] p-1 font-semibold ${
                    t === myTeamSlot - 1
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-zinc-500"
                  }`}
                >
                  {t === myTeamSlot - 1 ? "★ " : ""}Team {t + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rounds }, (_, r) => {
              const round = r + 1;
              return (
                <tr key={round}>
                  <td className="sticky left-0 z-10 bg-white p-1 text-center font-medium text-zinc-400 dark:bg-zinc-900">
                    {round}
                  </td>
                  {Array.from({ length: teams }, (_, col) => {
                    // Find the overall pick number in this round drafted by team `col`.
                    const base = (round - 1) * teams;
                    let pickNumber = 0;
                    for (let i = 1; i <= teams; i++) {
                      if (teamOnClock(base + i, teams) === col) {
                        pickNumber = base + i;
                        break;
                      }
                    }
                    const player = pickMap.get(pickNumber);
                    const isCurrent = pickNumber === currentPick;
                    const style = player
                      ? POSITION_STYLES[player.position]
                      : null;
                    return (
                      <td key={col} className="p-0.5">
                        {player ? (
                          <button
                            onClick={() => openPeek(player.id)}
                            title={`Details for ${player.name}`}
                            className={`flex h-9 w-full items-center gap-1 rounded px-1 py-0.5 text-left leading-tight transition active:scale-[0.97] ${style!.badge}`}
                          >
                            <PlayerAvatar player={player} size={22} />
                            <span className="min-w-0">
                              <span className="block truncate font-medium">
                                {player.name}
                              </span>
                              <span className="block truncate opacity-70">
                                {player.position} · {player.team}
                                {player.bye ? ` · B${player.bye}` : ""}
                              </span>
                            </span>
                          </button>
                        ) : (
                          <div
                            className={`flex h-9 items-center gap-1 rounded px-1 py-0.5 leading-tight ${
                              isCurrent
                                ? "border border-dashed border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30"
                                : "bg-zinc-50 dark:bg-zinc-950/40"
                            }`}
                          >
                            {isCurrent ? (
                              <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                on the clock
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
