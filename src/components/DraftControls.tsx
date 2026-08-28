"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import { nextPickForTeam, roundAndSlot } from "@/lib/snake";
import { gradePick } from "@/lib/pickGrade";

export default function DraftControls() {
  const {
    settings,
    picks,
    currentPick,
    onClockTeam,
    undo,
    canUndo,
    resetDraft,
    players,
    reloadPlayers,
    loading,
    injuryUpdatedAt,
    refreshingInjuries,
  } = useDraft();

  const byId = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.id, p);
    return m;
  }, [players]);

  const { round, slotInRound } = roundAndSlot(currentPick, settings.teams);
  const myTeamIndex = settings.myTeamSlot - 1;
  const isMyPick = onClockTeam === myTeamIndex;
  const nextMine = nextPickForTeam(myTeamIndex, settings.teams, currentPick);
  const picksUntilMine = nextMine - currentPick;

  const lastPick = picks[picks.length - 1];
  const lastPlayer = lastPick ? byId.get(lastPick.playerId) : null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-3 rounded-lg bg-zinc-100 px-3 py-1.5 dark:bg-zinc-800">
        <div className="text-center">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">
            Pick
          </div>
          <div className="text-lg font-bold tabular-nums leading-none text-zinc-900 dark:text-zinc-100">
            {currentPick}
          </div>
        </div>
        <div className="h-8 w-px bg-zinc-300 dark:bg-zinc-700" />
        <div className="text-center">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">
            Round
          </div>
          <div className="text-lg font-bold tabular-nums leading-none text-zinc-900 dark:text-zinc-100">
            {round}.{String(slotInRound).padStart(2, "0")}
          </div>
        </div>
      </div>

      {isMyPick ? (
        <div className="animate-pulse rounded-lg bg-emerald-500 px-3 py-2 text-sm font-bold text-white shadow">
          🎯 YOUR PICK — Team {settings.myTeamSlot}
        </div>
      ) : (
        <div className="rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-800">
          <span className="font-semibold text-zinc-700 dark:text-zinc-300">
            Team {onClockTeam + 1}
          </span>{" "}
          <span className="text-zinc-500">on the clock</span>
          <span className="ml-2 text-xs text-zinc-400">
            (your pick in {picksUntilMine})
          </span>
        </div>
      )}

      {lastPlayer && (
        <div className="hidden items-center gap-1.5 text-xs text-zinc-500 sm:flex">
          <span>
            Last: <span className="font-medium">{lastPlayer.name}</span> → Team{" "}
            {lastPick.teamIndex + 1}
          </span>
          {(() => {
            const g = gradePick(lastPlayer.adp, lastPick.pickNumber);
            if (g.kind === "fair") return null;
            return (
              <span
                className={`rounded px-1 py-0.5 text-[10px] font-bold ${
                  g.kind === "steal"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                }`}
              >
                {g.kind === "steal" ? `steal +${g.delta}` : `reach ${g.delta}`}
              </span>
            );
          })()}
        </div>
      )}

      <div className="ml-auto flex items-center gap-2">
        {/* Injury data rides a short cache; this forces a live pull. Worth a
            dedicated button because status moves by the hour on draft day. */}
        <button
          onClick={() => reloadPlayers({ fresh: true })}
          disabled={loading || refreshingInjuries}
          title={
            injuryUpdatedAt
              ? `Injury data as of ${new Date(injuryUpdatedAt).toLocaleTimeString()} — click for a live refresh`
              : "Pull the latest injury statuses"
          }
          className="min-h-[40px] rounded-md bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          {refreshingInjuries ? "Refreshing…" : "🩹 Injuries"}
        </button>
        <button
          onClick={undo}
          disabled={!canUndo}
          title="Step back through any change — picks, repairs, and resets alike"
          className="min-h-[40px] rounded-md bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          ↩ Undo
        </button>
        <button
          onClick={() => {
            if (
              picks.length === 0 ||
              window.confirm(
                "Reset the entire draft? Undo (u) will bring it back.",
              )
            ) {
              resetDraft();
            }
          }}
          className="min-h-[40px] rounded-md bg-rose-100 px-3 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-200 active:scale-95 dark:bg-rose-950 dark:text-rose-300 dark:hover:bg-rose-900"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
