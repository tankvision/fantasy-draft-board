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
    .normalize("NFD") // split accents off their base letter…
    .replace(/[\u0300-\u036f]/g, "") // …then drop them: "Piñeiro" -> "Pineiro"
    .toLowerCase()
    .replace(/[.'’`\-]/g, "")
    .split(/\s+/)
    .filter((w) => w && !NAME_SUFFIXES.has(w))
    .join(" ")
    .trim();
}

// Team abbreviations that differ between providers. Left side is any variant we
// might be handed; right side is the abbreviation FFC uses, which is what the
// player pool is keyed on.
const TEAM_ALIASES: Record<string, string> = {
  JAC: "JAX",
  WSH: "WAS",
  LVR: "LV",
  OAK: "LV",
  SD: "LAC",
  SDG: "LAC",
  STL: "LAR",
  SFO: "SF",
  GNB: "GB",
  KAN: "KC",
  NOR: "NO",
  NWE: "NE",
  TAM: "TB",
  ARZ: "ARI",
  BLT: "BAL",
  CLV: "CLE",
  HST: "HOU",
};

// Canonical team abbreviation for joins.
export function normalizeTeam(team: string): string {
  const t = (team || "").toUpperCase().trim();
  return TEAM_ALIASES[t] ?? t;
}

// Join key: defenses by team abbreviation, everyone else by name+position.
// Deliberately excludes team for non-DEF players — team abbreviations differ
// between providers (FFC / Sleeper / ESPN) and would break otherwise-good joins.
export function joinKey(name: string, position: string, team: string): string {
  if (position === "DEF") return `def|${normalizeTeam(team)}`;
  return `${normalizeName(name)}|${position}`;
}
