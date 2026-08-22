import type { LeagueSettings, Player, Position } from "@/lib/types";

// ADP-based Value Based Drafting (VBD).
//
// We have no free projections source, so we approximate value from ADP + roster
// demand: the "replacement level" at a position is the player who goes right
// around where that position's startable spots run out across the whole league.
//
// We score value as `ln(replacementADP / playerADP)` (×10 for readability).
// Using the log *ratio* rather than the raw ADP distance keeps the scarcity
// signal (a player well ahead of their replacement scores high) while avoiding
// the trap of raw distance, where a deep position like TE — whose replacement
// sits ~130 overall — makes every startable TE look absurdly valuable. Positive
// means above replacement; it trends to zero/negative for depth players.

// How the FLEX spots split across RB/WR/TE demand.
const FLEX_SHARE: Partial<Record<Position, number>> = {
  RB: 0.45,
  WR: 0.45,
  TE: 0.1,
};

export function attachValue(
  players: Player[],
  settings: LeagueSettings,
): Player[] {
  const { teams, roster } = settings;

  // Startable demand per position across the league (starters + flex share).
  const demand: Record<Position, number> = {
    QB: teams * roster.QB,
    RB: teams * roster.RB,
    WR: teams * roster.WR,
    TE: teams * roster.TE,
    K: teams * roster.K,
    DEF: teams * roster.DEF,
  };
  for (const pos of ["RB", "WR", "TE"] as Position[]) {
    demand[pos] += teams * roster.FLEX * (FLEX_SHARE[pos] ?? 0);
  }

  // Players are already ADP-sorted overall; group preserves that order.
  const byPos = new Map<Position, Player[]>();
  for (const p of players) {
    const list = byPos.get(p.position) ?? [];
    list.push(p);
    byPos.set(p.position, list);
  }

  // Replacement ADP = ADP of the player at the demand cutoff for that position.
  const replacementAdp = new Map<Position, number>();
  for (const [pos, list] of byPos) {
    if (list.length === 0) continue;
    const cutoff = Math.max(1, Math.round(demand[pos]));
    const idx = Math.min(cutoff - 1, list.length - 1);
    replacementAdp.set(pos, list[idx].adp);
  }

  return players.map((p) => {
    const rep = replacementAdp.get(p.position) ?? p.adp;
    const score = p.adp > 0 ? Math.log(rep / p.adp) * 10 : 0;
    return { ...p, value: Math.round(score * 10) / 10 };
  });
}
