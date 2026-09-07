// Roster intelligence shared across My Team, the target callout, and the peek:
// starter assignment, positional needs, bye-week conflicts, need weighting, and
// handcuff detection. Pure functions over already-loaded players.

import type { Player, Position, RosterSlots } from "@/lib/types";

export const FLEX_ELIGIBLE: Position[] = ["RB", "WR", "TE"];

export type SlotType = Position | "FLEX" | "BENCH";

export interface FilledSlot {
  label: string;
  type: SlotType;
  player: Player | null;
}

// Expand roster counts into an ordered list of individual starter/bench slots.
export function buildSlots(roster: RosterSlots): { type: SlotType; label: string }[] {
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

export function slotAccepts(type: SlotType, pos: Position): boolean {
  if (type === "BENCH") return true;
  if (type === "FLEX") return FLEX_ELIGIBLE.includes(pos);
  return type === pos;
}

export interface RosterNeed {
  type: string;
  count: number;
}

// Greedily place each player (draft order) into the first open matching starter
// slot; overflow lands on the bench. Unfilled starter slots become needs.
export function assignStarters(
  myPlayers: Player[],
  roster: RosterSlots,
): {
  all: FilledSlot[];
  starters: FilledSlot[];
  bench: Player[];
  needs: RosterNeed[];
} {
  const slots = buildSlots(roster);
  const filled: FilledSlot[] = slots.map((s) => ({ ...s, player: null }));
  const bench: Player[] = [];

  for (const player of myPlayers) {
    let placed = false;
    for (const slot of filled) {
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
      const openBench = filled.find(
        (s) => s.type === "BENCH" && s.player === null,
      );
      if (openBench) openBench.player = player;
      else bench.push(player);
    }
  }

  const needMap = new Map<string, number>();
  for (const slot of filled) {
    if (slot.type !== "BENCH" && slot.player === null) {
      needMap.set(slot.type, (needMap.get(slot.type) ?? 0) + 1);
    }
  }

  return {
    all: filled,
    starters: filled.filter((s) => s.type !== "BENCH"),
    bench,
    needs: [...needMap.entries()].map(([type, count]) => ({ type, count })),
  };
}

export interface ByeConflict {
  week: number;
  players: Player[];
  severity: "high" | "med";
}

// Flag bye weeks where you'd struggle to field a lineup: 3+ starters on the
// same week, or 2+ starters at the same position that week.
export function byeConflicts(starters: FilledSlot[]): ByeConflict[] {
  const byWeek = new Map<number, Player[]>();
  for (const s of starters) {
    if (s.player?.bye) {
      const list = byWeek.get(s.player.bye) ?? [];
      list.push(s.player);
      byWeek.set(s.player.bye, list);
    }
  }
  const out: ByeConflict[] = [];
  for (const [week, players] of byWeek) {
    const posCounts = new Map<Position, number>();
    for (const p of players)
      posCounts.set(p.position, (posCounts.get(p.position) ?? 0) + 1);
    const maxSamePos = Math.max(...posCounts.values());
    if (players.length >= 3 || maxSamePos >= 2) {
      out.push({
        week,
        players,
        severity: players.length >= 3 ? "high" : "med",
      });
    }
  }
  // Worst first.
  return out.sort((a, b) => b.players.length - a.players.length);
}

export interface ByeRisk {
  week: number;
  count: number; // starters on that bye if you take him
  severity: "high" | "med";
}

// Would this position still land in a starting slot? Once your lineup is full,
// a shared bye stops mattering — that's what the bench is for — so the board
// must not keep warning about it for the back half of the draft.
export function wouldStart(pos: Position, needs: RosterNeed[]): boolean {
  if (needs.some((n) => n.type === pos)) return true;
  return FLEX_ELIGIBLE.includes(pos) && needs.some((n) => n.type === "FLEX");
}

// Prospective counterpart to `byeConflicts`. That one reports the damage after
// the fact, in My Team; this answers "what would taking him do?" while you're
// still choosing. Thresholds are deliberately identical, so a warning on the
// board and a conflict in My Team can never disagree.
export function byeRisk(
  player: Player,
  starters: FilledSlot[],
  needs: RosterNeed[],
): ByeRisk | null {
  if (!player.bye || !wouldStart(player.position, needs)) return null;

  const onBye = starters
    .map((s) => s.player)
    .filter((p): p is Player => p !== null && p.bye === player.bye);
  if (onBye.length === 0) return null;

  const count = onBye.length + 1;
  const samePos =
    onBye.filter((p) => p.position === player.position).length + 1;

  if (count >= 3) return { week: player.bye, count, severity: "high" };
  if (samePos >= 2) return { week: player.bye, count, severity: "med" };
  return null;
}

// Bye risk for every available player, keyed by id — one pass for the whole
// board rather than a scan per row.
export function byeRiskMap(
  myPlayers: Player[],
  allPlayers: Player[],
  roster: RosterSlots,
): Map<string, ByeRisk> {
  const { starters, needs } = assignStarters(myPlayers, roster);
  const out = new Map<string, ByeRisk>();
  for (const p of allPlayers) {
    const risk = byeRisk(p, starters, needs);
    if (risk) out.set(p.id, risk);
  }
  return out;
}

// Value multiplier for "best pick for your roster": boost positions you still
// need to start, gently fade positions that are covered. Value-led, not
// need-first — it nudges, it doesn't force reaches.
export function needWeight(
  pos: Position,
  needs: RosterNeed[],
  _roster: RosterSlots,
): number {
  const dedicated = needs.find((n) => n.type === pos)?.count ?? 0;
  const flex = needs.find((n) => n.type === "FLEX")?.count ?? 0;
  if (dedicated > 0) return 1.4;
  if (FLEX_ELIGIBLE.includes(pos) && flex > 0) return 1.15;
  // Don't surface K/DEF for "best for your roster" until actually needed.
  if ((pos === "K" || pos === "DEF") && dedicated === 0) return 0.5;
  return 1.0;
}

export interface Handcuff {
  starter: Player;
  handcuff: Player;
  available: boolean;
}

// Same-team backup RB directly below the starter on the depth chart, falling
// back to the next same-team RB by ADP. RB-focused (that's where it matters).
function backupFor(rb: Player, allPlayers: Player[]): Player | null {
  const mates = allPlayers.filter(
    (p) => p.position === "RB" && p.team === rb.team && p.id !== rb.id,
  );
  if (mates.length === 0) return null;
  const starterOrder = rb.depthChartOrder ?? 1;
  const below = mates
    .filter((p) => (p.depthChartOrder ?? 99) > starterOrder)
    .sort((a, b) => (a.depthChartOrder ?? 99) - (b.depthChartOrder ?? 99));
  if (below.length > 0) return below[0];
  // No usable depth-chart order — take the best-ADP other RB on the team.
  return mates.slice().sort((a, b) => a.adp - b.adp)[0] ?? null;
}

export function findHandcuffs(
  myPlayers: Player[],
  allPlayers: Player[],
  draftedIds: Set<string>,
): Handcuff[] {
  const out: Handcuff[] = [];
  for (const rb of myPlayers) {
    if (rb.position !== "RB") continue;
    const hc = backupFor(rb, allPlayers);
    if (hc) out.push({ starter: rb, handcuff: hc, available: !draftedIds.has(hc.id) });
  }
  return out;
}

// Available backups to my rostered RBs — for flagging on the board.
export function handcuffTargets(
  myPlayers: Player[],
  allPlayers: Player[],
  draftedIds: Set<string>,
): Set<string> {
  const ids = new Set<string>();
  for (const { handcuff, available } of findHandcuffs(
    myPlayers,
    allPlayers,
    draftedIds,
  )) {
    if (available) ids.add(handcuff.id);
  }
  return ids;
}

// Depth-chart context for the peek, e.g. "RB2 — behind Bijan Robinson" or
// "RB1 — starter · backup: Tyler Allgeier". Best-effort; undefined if unknown.
export function depthChartLabel(
  player: Player,
  allPlayers: Player[],
): string | undefined {
  const order = player.depthChartOrder;
  if (!order) return undefined;
  const slot = `${player.depthChartPosition ?? player.position}${order}`;
  const mates = allPlayers.filter(
    (p) =>
      p.position === player.position &&
      p.team === player.team &&
      p.id !== player.id,
  );
  if (order === 1) {
    const backup = mates
      .filter((p) => (p.depthChartOrder ?? 99) > 1)
      .sort((a, b) => (a.depthChartOrder ?? 99) - (b.depthChartOrder ?? 99))[0];
    return backup ? `${slot} — starter · backup: ${backup.name}` : `${slot} — starter`;
  }
  const ahead = mates
    .filter((p) => (p.depthChartOrder ?? 0) < order)
    .sort((a, b) => (b.depthChartOrder ?? 0) - (a.depthChartOrder ?? 0))[0];
  return ahead ? `${slot} — behind ${ahead.name}` : slot;
}
