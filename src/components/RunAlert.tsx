"use client";

import { useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player, Position } from "@/lib/types";

const WINDOW = 8; // look back this many picks
const THRESHOLD = 4; // this many at one position triggers a "run"

export default function RunAlert() {
  const { picks, players } = useDraft();

  const byId = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.id, p);
    return m;
  }, [players]);

  const run = useMemo(() => {
    const recent = picks.slice(-WINDOW);
    const counts = new Map<Position, number>();
    for (const pick of recent) {
      const player = byId.get(pick.playerId);
      if (!player) continue;
      counts.set(player.position, (counts.get(player.position) ?? 0) + 1);
    }
    let top: { pos: Position; count: number } | null = null;
    for (const [pos, count] of counts) {
      if (count >= THRESHOLD && (!top || count > top.count)) {
        top = { pos, count };
      }
    }
    return top;
  }, [picks, byId]);

  if (!run) return null;

  return (
    <div className="rounded-md bg-amber-100 px-3 py-1.5 text-sm font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
      🏃 {run.pos} run — {run.count} of the last {Math.min(WINDOW, picks.length)}{" "}
      picks. Consider grabbing your {run.pos} target soon.
    </div>
  );
}
