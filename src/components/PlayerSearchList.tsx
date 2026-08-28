"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { normalizeName } from "@/lib/names";
import { roundAndSlot } from "@/lib/snake";
import PlayerAvatar from "@/components/PlayerAvatar";

// Search results over the *whole* player pool, drafted players included.
//
// Hiding drafted players is what made a mis-recorded pick unfindable: the one
// moment you most need to look someone up is when they've been wrongly marked
// taken, and that was exactly when they vanished. So a drafted player always
// comes back — annotated with where they went — and the caller decides what
// tapping them does.

export interface SearchHit {
  player: Player;
  pick: { pickNumber: number; teamIndex: number } | null;
}

// Rank: whole-name prefix, then any-word prefix, then a loose contains. Within
// a band, ADP order. Team and position codes match too ("SF", "TE"), which is
// how you sweep a team's players when a run is on.
function score(p: Player, q: string): number | null {
  const name = normalizeName(p.name);
  if (name.startsWith(q)) return 0;
  if (name.split(" ").some((w) => w.startsWith(q))) return 1;
  if (name.includes(q)) return 2;
  if (p.team.toLowerCase() === q || p.position.toLowerCase() === q) return 3;
  return null;
}

export function useSearchHits(query: string, limit = 40): SearchHit[] {
  const { players, deepPlayers, pickOf } = useDraft();
  return useMemo(() => {
    // normalizeName on both sides makes the search accent- and punctuation-
    // blind, so "pineiro" finds "Piñeiro" and "smith njigba" finds the hyphen.
    const q = normalizeName(query);
    if (!q) return [];
    const scored: { hit: SearchHit; rank: number }[] = [];
    // The ADP pool first, then everyone else on an NFL roster. Deep players
    // carry a sentinel ADP, so the secondary sort already drops them below
    // every ranked player of the same match quality — a search for "hill"
    // shows the drafted-relevant Hills before Justice Hill, but still shows
    // Justice Hill, which is the whole point.
    for (const player of players) {
      const rank = score(player, q);
      if (rank === null) continue;
      scored.push({ hit: { player, pick: pickOf.get(player.id) ?? null }, rank });
    }
    for (const player of deepPlayers) {
      const rank = score(player, q);
      if (rank === null) continue;
      scored.push({ hit: { player, pick: pickOf.get(player.id) ?? null }, rank });
    }
    scored.sort((a, b) => a.rank - b.rank || a.hit.player.adp - b.hit.player.adp);
    return scored.slice(0, limit).map((s) => s.hit);
  }, [players, deepPlayers, pickOf, query, limit]);
}

export function DraftedTag({
  pick,
  teams,
}: {
  pick: { pickNumber: number; teamIndex: number };
  teams: number;
}) {
  const { round, slotInRound } = roundAndSlot(pick.pickNumber, teams);
  return (
    <span className="shrink-0 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
      ✔ {round}.{String(slotInRound).padStart(2, "0")} · Tm{" "}
      {pick.teamIndex + 1}
    </span>
  );
}

export default function PlayerSearchList({
  hits,
  onSelect,
  disableDrafted = false,
  emptyLabel = "No players match.",
}: {
  hits: SearchHit[];
  onSelect: (hit: SearchHit) => void;
  // The pick editor can't put an already-drafted player into another slot, so
  // it greys them out. The global search still lets you tap through to them.
  disableDrafted?: boolean;
  emptyLabel?: string;
}) {
  const { settings } = useDraft();

  if (hits.length === 0)
    return (
      <p className="p-4 text-center text-sm text-zinc-500">{emptyLabel}</p>
    );

  return (
    <ul className="flex flex-col gap-1">
      {hits.map(({ player, pick }) => {
        const style = POSITION_STYLES[player.position];
        const blocked = disableDrafted && pick !== null;
        return (
          <li key={player.id}>
            <button
              onClick={() => !blocked && onSelect({ player, pick })}
              disabled={blocked}
              title={
                blocked
                  ? `${player.name} is already in the draft — remove that pick first`
                  : undefined
              }
              className={`flex w-full items-center gap-2 rounded-md border-l-4 ${style.accent} bg-white px-2 py-2 text-left transition dark:bg-zinc-900 ${
                blocked
                  ? "cursor-not-allowed opacity-45"
                  : "hover:bg-zinc-50 active:scale-[0.99] dark:hover:bg-zinc-800/60"
              }`}
            >
              <PlayerAvatar player={player} size={26} />
              <span
                className={`w-11 shrink-0 rounded px-1 py-0.5 text-center text-[11px] font-semibold ${style.badge}`}
              >
                {player.position}
                {player.deep ? "" : player.posRank}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {player.name}
                </span>
                <span className="block truncate text-xs text-zinc-500">
                  {player.team}
                  {player.bye ? ` · Bye ${player.bye}` : ""}
                  {player.deep ? (
                    <>
                      {" "}
                      ·{" "}
                      <span
                        className="font-medium text-zinc-400"
                        title="On an NFL roster but outside the ADP pool — no ranking or projected value"
                      >
                        off-board
                      </span>
                      {player.status && player.status !== "Active"
                        ? ` · ${player.status}`
                        : ""}
                    </>
                  ) : (
                    ` · ADP ${player.adpFormatted}`
                  )}
                </span>
              </span>
              {pick && <DraftedTag pick={pick} teams={settings.teams} />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
