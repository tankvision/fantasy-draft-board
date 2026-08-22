import type { Player } from "@/lib/types";

// "Will this player survive to my next pick?" We model a player's actual draft
// slot as Normal(mean = adp, sd = max(stdev, 4)) and ask the probability their
// slot lands at or after the given pick (i.e. they're still on the board).

// Abramowitz & Stegun 7.1.26 approximation of the error function.
function erf(x: number): number {
  const sign = Math.sign(x);
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(x: number, mean: number, sd: number): number {
  return 0.5 * (1 + erf((x - mean) / (sd * Math.SQRT2)));
}

// Probability the player is still available AT `atPick` (a later pick number).
// Returns 0..1. Larger ADP than the pick → high survival.
export function survivalProbability(player: Player, atPick: number): number {
  const sd = Math.max(player.stdev, 4);
  // P(draft slot >= atPick) = 1 - CDF(atPick - 0.5)
  const p = 1 - normalCdf(atPick - 0.5, player.adp, sd);
  return Math.min(1, Math.max(0, p));
}

export type Availability = "gone" | "tossup" | "safe";

export function classifyAvailability(prob: number): Availability {
  if (prob < 0.25) return "gone"; // won't last — grab now if you want them
  if (prob > 0.6) return "safe"; // likely still there next time — can wait
  return "tossup";
}

// The single best player to target now: among the candidates, the highest-value
// one that probably WON'T survive to the next pick (so waiting risks losing
// them). Falls back to the highest-value candidate if everything looks safe.
export function bestTargetNow(
  candidates: Player[],
  nextPick: number,
): Player | null {
  if (candidates.length === 0) return null;
  const atRisk = candidates.filter(
    (p) => survivalProbability(p, nextPick) < 0.6,
  );
  const pool = atRisk.length > 0 ? atRisk : candidates;
  return pool.reduce((best, p) => (p.value > best.value ? p : best), pool[0]);
}
