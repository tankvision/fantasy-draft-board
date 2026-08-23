"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player, Position, RosterSlots } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import PlayerAvatar from "@/components/PlayerAvatar";

const FLEX_ELIGIBLE: Position[] = ["RB", "WR", "TE"];

type SlotType = Position | "FLEX" | "BENCH";

interface FilledSlot {
  label: string;
  type: SlotType;
  player: Player | null;
}

// Expand roster counts into an ordered list of individual starter/bench slots.
function buildSlots(roster: RosterSlots): { type: SlotType; label: string }[] {
  const out: { type: SlotType; label: string }[] = [];
  const push = (type: SlotType, count: number) => {
    for (let i = 0; i < count; i++) {
      out.push({ type, label: count > 1 ? `${type}${i + 1}` : type });
    }
  };
  push("QB", roster.QB);
  push("RB", roster.RB);
  push("WR", roster.WR);
  push("TE", roster.TE);
  push("FLEX", roster.FLEX);
  push("K", roster.K);
  push("DEF", roster.DEF);
  push("BENCH", roster.BENCH);
  return out;
}

function slotAccepts(type: SlotType, pos: Position): boolean {
  if (type === "BENCH") return true;
  if (type === "FLEX") return FLEX_ELIGIBLE.includes(pos);
  return type === pos;
}

export default function MyTeam() {
  const { settings, picks, players, openPeek } = useDraft();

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

  const { filled, needs } = useMemo(() => {
    const slots = buildSlots(settings.roster);
    const filledSlots: FilledSlot[] = slots.map((s) => ({ ...s, player: null }));
    // Greedy: place each player (draft order) into the first open matching
    // starter slot; overflow lands on the bench.
    for (const player of myPlayers) {
      let placed = false;
      for (const slot of filledSlots) {
        if (
          slot.type !== "BENCH" &&
          slot.player === null &&
          slotAccepts(slot.type, player.position)
        ) {
          slot.player = player;
          placed = true;
          break;
        }
      }
      if (!placed) {
        const bench = filledSlots.find(
          (s) => s.type === "BENCH" && s.player === null,
        );
        if (bench) bench.player = player;
      }
    }
    // Remaining unfilled starter slots = positional needs.
    const needMap = new Map<string, number>();
    for (const slot of filledSlots) {
      if (slot.type !== "BENCH" && slot.player === null) {
        needMap.set(slot.type, (needMap.get(slot.type) ?? 0) + 1);
      }
    }
    return {
      filled: filledSlots,
      needs: [...needMap.entries()].map(([type, count]) => ({ type, count })),
    };
  }, [myPlayers, settings.roster]);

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

      <div className="flex flex-col gap-1 p-2">
        {filled.map((slot, i) => {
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
