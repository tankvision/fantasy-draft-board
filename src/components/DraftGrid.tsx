"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { teamOnClock } from "@/lib/snake";
import { gradePick } from "@/lib/pickGrade";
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

  // Biggest steal / reach so far, for the header read-out.
  const extremes = useMemo(() => {
    let steal: { name: string; delta: number } | null = null;
    let reach: { name: string; delta: number } | null = null;
    for (const pick of picks) {
      const p = byId.get(pick.playerId);
      if (!p) continue;
      const { delta } = gradePick(p.adp, pick.pickNumber);
      if (delta >= 10 && (!steal || delta > steal.delta))
        steal = { name: p.name, delta };
      if (delta <= -10 && (!reach || delta < reach.delta))
        reach = { name: p.name, delta };
    }
    return { steal, reach };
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
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            Draft Board
            <span className="ml-2 text-xs font-normal text-zinc-400">
              all {teams} teams
            </span>
          </h2>
          {(extremes.steal || extremes.reach) && (
            <div className="flex gap-3 text-xs">
              {extremes.steal && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  Steal: {extremes.steal.name.split(" ").slice(-1)[0]} ▲
                  {extremes.steal.delta}
                </span>
              )}
              {extremes.reach && (
                <span className="text-rose-500">
                  Reach: {extremes.reach.name.split(" ").slice(-1)[0]} ▼
                  {Math.abs(extremes.reach.delta)}
                </span>
              )}
            </div>
          )}
        </div>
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
                    const grade = player
                      ? gradePick(player.adp, pickNumber)
                      : null;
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
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">
                                {player.name}
                              </span>
                              <span className="block truncate opacity-70">
                                {player.position} · {player.team}
                                {player.bye ? ` · B${player.bye}` : ""}
                              </span>
                            </span>
                            {grade && grade.kind !== "fair" && (
                              <span
                                className={`shrink-0 text-[10px] font-bold ${
                                  grade.kind === "steal"
                                    ? "text-emerald-700 dark:text-emerald-300"
                                    : "text-rose-600 dark:text-rose-300"
                                }`}
                                title={
                                  grade.kind === "steal"
                                    ? `Steal — ${grade.delta} past ADP`
                                    : `Reach — ${Math.abs(grade.delta)} ahead of ADP`
                                }
                              >
                                {grade.kind === "steal"
                                  ? `▲${grade.delta}`
                                  : `▼${Math.abs(grade.delta)}`}
                              </span>
                            )}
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
