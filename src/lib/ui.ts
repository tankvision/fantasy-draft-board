import type { InjuryRisk, InjuryStatus, Position } from "@/lib/types";

// Position color coding used across the board. Tailwind classes are static
// strings (not composed at runtime) so the compiler always sees them.
export const POSITION_STYLES: Record<
  Position,
  { badge: string; accent: string; dot: string }
> = {
  QB: {
    badge: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
    accent: "border-l-rose-400 dark:border-l-rose-600",
    dot: "bg-rose-500",
  },
  RB: {
    badge:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    accent: "border-l-emerald-400 dark:border-l-emerald-600",
    dot: "bg-emerald-500",
  },
  WR: {
    badge: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
    accent: "border-l-sky-400 dark:border-l-sky-600",
    dot: "bg-sky-500",
  },
  TE: {
    badge:
      "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    accent: "border-l-amber-400 dark:border-l-amber-600",
    dot: "bg-amber-500",
  },
  K: {
    badge:
      "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
    accent: "border-l-violet-400 dark:border-l-violet-600",
    dot: "bg-violet-500",
  },
  DEF: {
    badge:
      "bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300",
    accent: "border-l-stone-400 dark:border-l-stone-600",
    dot: "bg-stone-500",
  },
};

// Compact injury badges. `short` is the abbreviation shown on the board.
export const INJURY_STYLES: Record<
  InjuryStatus,
  { short: string; cls: string }
> = {
  Questionable: {
    short: "Q",
    cls: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  },
  Doubtful: {
    short: "D",
    cls: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  },
  Out: {
    short: "O",
    cls: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  },
  IR: {
    short: "IR",
    cls: "bg-rose-200 text-rose-800 dark:bg-rose-900 dark:text-rose-200",
  },
  PUP: {
    short: "PUP",
    cls: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  },
  Sus: {
    short: "SUS",
    cls: "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200",
  },
  COV: {
    short: "COV",
    cls: "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200",
  },
};

// Categorical injury-risk rating (from an imported sheet), green → red.
export const INJURY_RISK_STYLES: Record<
  InjuryRisk,
  { label: string; dot: string; text: string }
> = {
  Low: {
    label: "Low",
    dot: "bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  Medium: {
    label: "Med",
    dot: "bg-amber-500",
    text: "text-amber-600 dark:text-amber-400",
  },
  High: {
    label: "High",
    dot: "bg-orange-500",
    text: "text-orange-600 dark:text-orange-400",
  },
  VeryHigh: {
    label: "Very High",
    dot: "bg-rose-500",
    text: "text-rose-600 dark:text-rose-400",
  },
};

// Map a value within [min,max] to a 0..1 fraction for heatmap shading.
export function shadeFraction(value: number, min: number, max: number): number {
  if (max <= min) return 0.5;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

// Team-context badges (new staff, QB change, projected volume shift).
// Kept as complete static strings so the Tailwind compiler always sees them.
export const TEAM_SIGNAL_STYLES = {
  run: {
    label: "RUN↓",
    cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  },
  pass: {
    label: "PASS↑",
    cls: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  },
  rookieQb: {
    label: "QB-R",
    cls: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  },
  newQb: {
    label: "QB-N",
    cls: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  },
} as const;
