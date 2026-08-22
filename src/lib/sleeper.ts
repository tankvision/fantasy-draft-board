import type { InjuryStatus } from "@/lib/types";

// Server-side Sleeper enrichment. The players endpoint is ~10MB, so we fetch it
// with no HTTP caching and instead keep a module-level in-memory index with a
// TTL — it's parsed at most a couple of times a day per server process.
//
// We only index players that currently carry an injury status (a few hundred),
// keyed for a best-effort join against the FFC list. Everything here is
// best-effort: any failure degrades to "no injury data", never an error.

const TTL_MS = 12 * 60 * 60 * 1000; // 12h
const SLEEPER_URL = "https://api.sleeper.app/v1/players/nfl";

const NAME_SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

// Shared name normalizer (used for both sides of the join).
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
export function joinKey(name: string, position: string, team: string): string {
  if (position === "DEF") return `def|${(team || "").toUpperCase()}`;
  return `${normalizeName(name)}|${position}`;
}

function normalizeInjury(raw: unknown): InjuryStatus | undefined {
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  const s = raw.trim().toLowerCase();
  if (s.startsWith("q")) return "Questionable";
  if (s.startsWith("d")) return "Doubtful";
  if (s === "out" || s === "o") return "Out";
  if (s === "ir") return "IR";
  if (s === "pup") return "PUP";
  if (s.startsWith("sus")) return "Sus";
  if (s.startsWith("cov")) return "COV";
  return undefined;
}

interface SleeperPlayer {
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  position?: string | null;
  team?: string | null;
  injury_status?: string | null;
  years_exp?: number | null;
}

export interface SleeperEntry {
  sleeperId: string;
  injuryStatus?: InjuryStatus;
  rookie: boolean;
}

const FANTASY_POSITIONS = new Set(["QB", "RB", "WR", "TE", "K", "DEF"]);

let cache: { at: number; index: Map<string, SleeperEntry> } | null = null;
let inFlight: Promise<Map<string, SleeperEntry>> | null = null;

// Index every fantasy-relevant player (not just injured ones) so we can attach
// headshots and rookie flags in addition to injury status.
function buildIndex(
  raw: Record<string, SleeperPlayer>,
): Map<string, SleeperEntry> {
  const index = new Map<string, SleeperEntry>();
  for (const [id, p] of Object.entries(raw)) {
    const position = p.position ?? "";
    if (!FANTASY_POSITIONS.has(position)) continue;
    const entry: SleeperEntry = {
      sleeperId: id,
      injuryStatus: normalizeInjury(p.injury_status),
      rookie: p.years_exp === 0,
    };
    if (position === "DEF") {
      if (p.team) index.set(joinKey("", "DEF", p.team), entry);
    } else {
      const name = p.full_name ?? `${p.first_name ?? ""} ${p.last_name ?? ""}`;
      if (name.trim()) index.set(joinKey(name, position, p.team ?? ""), entry);
    }
  }
  return index;
}

export async function getSleeperIndex(): Promise<Map<string, SleeperEntry>> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.index;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const res = await fetch(SLEEPER_URL, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Sleeper ${res.status}`);
      const raw = (await res.json()) as Record<string, SleeperPlayer>;
      const index = buildIndex(raw);
      cache = { at: Date.now(), index };
      return index;
    } catch {
      // On failure keep serving any prior (stale) index; otherwise empty.
      return cache?.index ?? new Map<string, SleeperEntry>();
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}
