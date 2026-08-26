// Player-name normalization and join keys.
//
// This module is deliberately free of any Next.js import. It is reached from
// client components (via `sheet.ts` -> `store.tsx` / `ImportSheet.tsx`) *and*
// from server-only modules that use `next/cache`, so keeping it pure is what
// stops the data-cache machinery being pulled into the browser bundle.

const NAME_SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

// Shared name normalizer (used for both sides of every join).
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.'’`\-]/g, "")
    .split(/\s+/)
    .filter((w) => w && !NAME_SUFFIXES.has(w))
    .join(" ")
    .trim();
}

// Join key: defenses by team abbreviation, everyone else by name+position.
// Deliberately excludes team for non-DEF players — team abbreviations differ
// between providers (FFC / Sleeper / ESPN) and would break otherwise-good joins.
export function joinKey(name: string, position: string, team: string): string {
  if (position === "DEF") return `def|${(team || "").toUpperCase()}`;
  return `${normalizeName(name)}|${position}`;
}
