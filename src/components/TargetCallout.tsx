"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { nextPickForTeam } from "@/lib/snake";
import { bestTargetNow, survivalProbability } from "@/lib/projection";

function Chip({ player, pct }: { player: Player; pct: number }) {
  const style = POSITION_STYLES[player.position];
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 py-0.5 pl-1 pr-2 text-xs dark:bg-zinc-800">
      <span className={`rounded-full px-1 text-[10px] font-semibold ${style.badge}`}>
        {player.position}
      </span>
      <span className="font-medium text-zinc-700 dark:text-zinc-200">
        {player.name.split(" ").slice(-1)[0]}
      </span>
      <span className="tabular-nums text-zinc-400">{pct}%</span>
    </span>
  );
}

export default function TargetCallout() {
  const { players, queue, draftedIds, settings, currentPick, onClockTeam } =
    useDraft();

  const byId = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.id, p);
    return m;
  }, [players]);

  const isMyPick = onClockTeam === settings.myTeamSlot - 1;
  const myNextPick = nextPickForTeam(
    settings.myTeamSlot - 1,
    settings.teams,
    isMyPick ? currentPick + 1 : currentPick,
  );
  const picksAway = myNextPick - currentPick;

  // Candidates: your queued players (available), or the top value players if the
  // queue is empty. This is what "projected target" reasons over.
  const candidates = useMemo(() => {
    const queued = queue
      .filter((id) => !draftedIds.has(id))
      .map((id) => byId.get(id))
      .filter((p): p is Player => Boolean(p));
    if (queued.length > 0) return queued;
    return players
      .filter((p) => !draftedIds.has(p.id))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }, [queue, players, draftedIds, byId]);

  const target = bestTargetNow(candidates, myNextPick);
  const wontLast = candidates
    .filter((p) => survivalProbability(p, myNextPick) < 0.25)
    .slice(0, 4);
  const canWait = candidates
    .filter((p) => survivalProbability(p, myNextPick) > 0.6)
    .slice(0, 4);

  if (candidates.length === 0) return null;

  return (
    <section
      className={`rounded-lg border p-3 ${
        isMyPick
          ? "border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/30"
          : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
      }`}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          {isMyPick ? "🎯 Draft now" : "Projected target"}
        </h2>
        <span className="text-xs text-zinc-400">
          {isMyPick ? "you're on the clock" : `next pick in ${picksAway}`}
        </span>
      </div>

      {target && (
        <div className="mt-1.5 flex items-center gap-2">
          <span
            className={`rounded px-1.5 py-0.5 text-xs font-semibold ${POSITION_STYLES[target.position].badge}`}
          >
            {target.position}
            {target.posRank}
          </span>
          <span className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
            {target.name}
          </span>
          <span className="text-xs text-zinc-400">
            ADP {target.adpFormatted} ·{" "}
            {Math.round(survivalProbability(target, myNextPick) * 100)}% to last
          </span>
        </div>
      )}

      {(wontLast.length > 0 || canWait.length > 0) && (
        <div className="mt-2 flex flex-col gap-1.5 text-xs">
          {wontLast.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-medium text-rose-600 dark:text-rose-400">
                Won&apos;t last:
              </span>
              {wontLast.map((p) => (
                <Chip
                  key={p.id}
                  player={p}
                  pct={Math.round(survivalProbability(p, myNextPick) * 100)}
                />
              ))}
            </div>
          )}
          {canWait.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-medium text-sky-600 dark:text-sky-400">
                Can wait:
              </span>
              {canWait.map((p) => (
                <Chip
                  key={p.id}
                  player={p}
                  pct={Math.round(survivalProbability(p, myNextPick) * 100)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
