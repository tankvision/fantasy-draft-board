// Grade a made pick against ADP. A player who fell past their ADP is a "steal";
// one taken well ahead of ADP is a "reach". Delta is picks relative to ADP.

export type PickKind = "steal" | "reach" | "fair";

export interface PickGrade {
  delta: number; // pickNumber - adp; positive = fell (steal), negative = early (reach)
  kind: PickKind;
}

const NOTABLE = 10; // |delta| at/above this is worth calling out

export function gradePick(
  adp: number,
  pickNumber: number,
  deep = false,
): PickGrade {
  // Deep-pool players carry a sentinel ADP because they have no real one, so
  // there is nothing to grade against. Without this, a late handcuff pick
  // renders as a "▼9849 reach".
  if (deep || !Number.isFinite(adp) || adp <= 0) return { delta: 0, kind: "fair" };
  const delta = Math.round(pickNumber - adp);
  let kind: PickKind = "fair";
  if (delta >= NOTABLE) kind = "steal";
  else if (delta <= -NOTABLE) kind = "reach";
  return { delta, kind };
}
