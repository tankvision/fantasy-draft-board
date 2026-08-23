"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import { POSITIONS, type Player, type Position } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { roundAndSlot } from "@/lib/snake";
import PlayerAvatar from "@/components/PlayerAvatar";

// Effective value/tier prefer imported-sheet data, falling back to derived.
const effValue = (p: Player) => p.sheetValue ?? p.value;
const effTier = (p: Player) => p.sheetTier ?? p.tier;

// How the FLEX spots split across RB/WR/TE demand (mirrors value.ts).
const FLEX_SHARE: Partial<Record<Position, number>> = { RB: 0.45, WR: 0.45, TE: 0.1 };

const POS_LABEL: Record<Position, string> = {
  QB: "QB",
  RB: "RB",
  WR: "WR",
  TE: "TE",
  K: "K",
  DEF: "DST",
};

function fmtVal(v: number): string {
  const r = Math.round(v * 10) / 10;
  return r > 0 ? `+${r}` : `${r}`;
}

interface Row {
  player: Player;
  posRank: number; // value-based rank within position (1 = best)
  vrk: string | null; // overall value rank as round.pick ("2.05"), K/DST excluded
  tierBreak: boolean; // first player of a new tier
  cliff: number | null; // value drop to the previous player, when notable
  atBaseline: boolean; // this row sits at the replacement line
}

export default function PositionalValue() {
  const { players, draftedIds, picks, settings, queue, openPeek } = useDraft();

  const queued = useMemo(() => new Set(queue), [queue]);
  const myTeamIndex = settings.myTeamSlot - 1;

  // Player id -> 0-based team that drafted them (for the strike-out styling).
  const drafterOf = useMemo(() => {
    const m = new Map<string, number>();
    for (const pk of picks) m.set(pk.playerId, pk.teamIndex);
    return m;
  }, [picks]);

  // Overall value rank across QB/RB/WR/TE only (K/DST are ranked separately),
  // matching the sheet's VRK convention. Formatted as round.pick.
  const vrkMap = useMemo(() => {
    const ranked = players
      .filter((p) => p.position !== "K" && p.position !== "DEF")
      .sort((a, b) => effValue(b) - effValue(a));
    const m = new Map<string, string>();
    ranked.forEach((p, i) => {
      const { round, slotInRound } = roundAndSlot(i + 1, settings.teams);
      m.set(p.id, `${round}.${String(slotInRound).padStart(2, "0")}`);
    });
    return m;
  }, [players, settings.teams]);

  // Startable demand per position across the league (starters + flex share).
  const demand = useMemo(() => {
    const { teams, roster } = settings;
    const d: Record<Position, number> = {
      QB: teams * roster.QB,
      RB: teams * roster.RB,
      WR: teams * roster.WR,
      TE: teams * roster.TE,
      K: teams * roster.K,
      DEF: teams * roster.DEF,
    };
    for (const pos of ["RB", "WR", "TE"] as Position[])
      d[pos] += teams * roster.FLEX * (FLEX_SHARE[pos] ?? 0);
    return d;
  }, [settings]);

  // One column per position: players sorted by value, with tier/cliff/baseline
  // markers computed in order.
  const columns = useMemo(() => {
    const byPos = new Map<Position, Player[]>();
    for (const p of players) {
      const list = byPos.get(p.position) ?? [];
      list.push(p);
      byPos.set(p.position, list);
    }

    return POSITIONS.map((pos) => {
      const sorted = (byPos.get(pos) ?? []).sort(
        (a, b) => effValue(b) - effValue(a),
      );
      const baselineIdx = Math.max(0, Math.round(demand[pos]) - 1); // 0-based
      const rows: Row[] = sorted.map((player, i) => {
        const prev = sorted[i - 1];
        const drop = prev ? effValue(prev) - effValue(player) : 0;
        return {
          player,
          posRank: i + 1,
          vrk: vrkMap.get(player.id) ?? null,
          tierBreak: Boolean(prev) && effTier(prev) !== effTier(player),
          cliff: drop >= 3 ? drop : null,
          atBaseline: i === baselineIdx,
        };
      });
      const startableLeft = sorted.filter(
        (p) => effValue(p) > 0 && !draftedIds.has(p.id),
      ).length;
      return { pos, rows, baselineIdx, startableLeft };
    });
  }, [players, demand, vrkMap, draftedIds]);

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 p-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Positional Value
          <span className="ml-2 text-xs font-normal text-zinc-400">
            by position &amp; value rank
          </span>
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
          <span>
            <span className="font-semibold text-zinc-500 dark:text-zinc-300">
              VAL
            </span>{" "}
            value vs replacement
          </span>
          <span>
            <span className="font-semibold text-zinc-500 dark:text-zinc-300">
              VRK
            </span>{" "}
            overall value rank
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-3 border-b border-dashed border-amber-500" />
            replacement line
          </span>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-x-auto p-2">
        <div className="flex h-full gap-2">
          {columns.map(({ pos, rows, startableLeft }) => {
            const style = POSITION_STYLES[pos];
            const scarce = pos !== "K" && pos !== "DEF";
            return (
              <div
                key={pos}
                className="flex min-h-0 w-[210px] shrink-0 flex-col rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between gap-1 border-b border-zinc-200 px-2 py-1.5 dark:border-zinc-800">
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-bold ${style.badge}`}
                  >
                    {POS_LABEL[pos]}
                  </span>
                  {scarce && (
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        startableLeft <= 3
                          ? "text-rose-600 dark:text-rose-400"
                          : startableLeft <= 6
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-zinc-400"
                      }`}
                      title="Startable-caliber players still available"
                    >
                      {startableLeft} left
                    </span>
                  )}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {rows.map((row) => (
                    <PlayerRow
                      key={row.player.id}
                      row={row}
                      drafterTeam={drafterOf.get(row.player.id)}
                      isMine={drafterOf.get(row.player.id) === myTeamIndex}
                      isQueued={queued.has(row.player.id)}
                      onPeek={openPeek}
                    />
                  ))}
                  {rows.length === 0 && (
                    <p className="p-3 text-center text-xs text-zinc-400">
                      No players.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function PlayerRow({
  row,
  drafterTeam,
  isMine,
  isQueued,
  onPeek,
}: {
  row: Row;
  drafterTeam: number | undefined;
  isMine: boolean;
  isQueued: boolean;
  onPeek: (id: string) => void;
}) {
  const { player, posRank, vrk, tierBreak, cliff, atBaseline } = row;
  const drafted = drafterTeam !== undefined;
  const val = effValue(player);
  const shade =
    effTier(player) % 2 === 0
      ? "bg-zinc-50 dark:bg-zinc-800/40"
      : "bg-transparent";

  return (
    <>
      {tierBreak && (
        <div className="flex items-center gap-1.5 bg-white px-2 pb-0.5 pt-1.5 dark:bg-zinc-900">
          <span className="text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
            Tier {effTier(player)}
          </span>
          <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
          {cliff !== null && (
            <span
              className="text-[9px] font-bold text-rose-500"
              title={`Value drop of ${Math.round(cliff)} from the tier above`}
            >
              ▼{Math.round(cliff)}
            </span>
          )}
        </div>
      )}
      <button
        onClick={() => onPeek(player.id)}
        title={`Details for ${player.name}`}
        className={`flex w-full items-center gap-1.5 border-l-2 px-2 py-1 text-left transition active:scale-[0.99] ${shade} ${
          isMine
            ? "border-l-emerald-500"
            : drafted
              ? "border-l-transparent opacity-45"
              : "border-l-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
        }`}
      >
        <span className="w-4 shrink-0 text-center text-[11px] font-medium tabular-nums text-zinc-400">
          {posRank}
        </span>
        <PlayerAvatar player={player} size={20} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="flex items-center gap-1">
            <span
              className={`truncate text-xs font-medium text-zinc-900 dark:text-zinc-100 ${
                drafted ? "line-through" : ""
              }`}
            >
              {player.name}
            </span>
            {isQueued && !drafted && (
              <span className="shrink-0 text-[10px] text-amber-400">★</span>
            )}
          </span>
          <span className="block truncate text-[10px] text-zinc-400">
            {player.team}
            {player.bye ? ` · B${player.bye}` : ""}
            {vrk ? ` · ${vrk}` : ""}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span
            className={`block text-xs font-semibold tabular-nums ${
              val > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-zinc-400"
            }`}
          >
            {fmtVal(val)}
          </span>
          <span className="block text-[10px] tabular-nums text-zinc-400">
            {player.adpFormatted}
          </span>
        </span>
      </button>
      {atBaseline && (
        <div
          className="mx-2 my-0.5 flex items-center gap-1"
          title="Replacement level — value falls off below here"
        >
          <span className="h-px flex-1 border-b border-dashed border-amber-400/70" />
          <span className="text-[8px] font-semibold uppercase tracking-wide text-amber-500">
            repl
          </span>
          <span className="h-px flex-1 border-b border-dashed border-amber-400/70" />
        </div>
      )}
    </>
  );
}
