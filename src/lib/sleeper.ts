import type { InjuryStatus } from "@/lib/types";
import { unstable_cache } from "next/cache";
import { joinKey, normalizeName } from "@/lib/names";

// Re-exported so existing importers of this module keep working.
export { joinKey, normalizeName };

// Server-side Sleeper enrichment. The players endpoint is ~10MB, so we fetch it
// with no HTTP caching and instead keep a module-level in-memory index with a
// TTL — it's parsed at most a couple of times a day per server process.
//
// We only index players that currently carry an injury status (a few hundred),
// keyed for a best-effort join against the FFC list. Everything here is
// best-effort: any failure degrades to "no injury data", never an error.

const TTL_MS = 12 * 60 * 60 * 1000; // 12h
const SLEEPER_URL = "https://api.sleeper.app/v1/players/nfl";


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
  age?: number | null;
  height?: string | null;
  weight?: string | null;
  college?: string | null;
  number?: number | null;
  depth_chart_order?: number | null;
  depth_chart_position?: string | null;
  status?: string | null;
  injury_body_part?: string | null;
  injury_notes?: string | null;
  injury_start_date?: string | null;
  news_updated?: number | null;
}

// Every team's current QB1, taken off the depth chart while we already have
// the full player file open. This deliberately does NOT come from the draftable
// ADP pool: a starter can sit outside the top ~266 picks (in 2026, Atlanta's
// and Cleveland's do), and their pass catchers still need the signal.
export interface QbStarter {
  name: string;
  team: string;
  yearsExp?: number;
  rookie: boolean;
}

// A player who exists in the NFL but not in the ADP pool. FFC lists only ~225
// players; a 12-team draft is 180 picks and late rounds go off-board, so
// handcuffs and deep sleepers (Justice Hill, say) simply had no entry to
// select. Sleeper's file is already downloaded and parsed here for enrichment,
// so carrying the names back out costs nothing extra.
export interface DeepPlayer {
  id: string; // namespaced on the way out of the API, see route.ts
  name: string;
  position: string;
  team: string;
  sleeperId: string;
  rookie?: boolean;
  injuryStatus?: InjuryStatus;
  status?: string;
  depthChartOrder?: number;
}

export interface SleeperSnapshot {
  index: Record<string, SleeperEntry>;
  qbStarters: Record<string, QbStarter>;
  deep: DeepPlayer[];
}

export interface SleeperEntry {
  sleeperId: string;
  injuryStatus?: InjuryStatus;
  rookie: boolean;
  // Richer detail for the player "peek" view (all best-effort / optional).
  age?: number;
  height?: string;
  weight?: string;
  college?: string;
  yearsExp?: number;
  jersey?: number;
  depthChartOrder?: number;
  depthChartPosition?: string;
  status?: string;
  injuryBodyPart?: string;
  injuryNotes?: string;
  injuryStartDate?: string;
  newsUpdated?: number;
}

// Drop nullish/empty values so we never attach empty strings onto players.
function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}
function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

const FANTASY_POSITIONS = new Set(["QB", "RB", "WR", "TE", "K", "DEF"]);

// Individual positions only — all 32 team defenses are in the ADP pool.
const DEEP_POSITIONS = new Set(["QB", "RB", "WR", "TE", "K"]);


// Index every fantasy-relevant player (not just injured ones) so we can attach
// headshots and rookie flags in addition to injury status.
function buildSnapshot(
  raw: Record<string, SleeperPlayer>,
): SleeperSnapshot {
  const index: Record<string, SleeperEntry> = {};
  const qbStarters: Record<string, QbStarter> = {};
  const deep: DeepPlayer[] = [];
  for (const [id, p] of Object.entries(raw)) {
    const position = p.position ?? "";
    if (!FANTASY_POSITIONS.has(position)) continue;
    const entry: SleeperEntry = {
      sleeperId: id,
      injuryStatus: normalizeInjury(p.injury_status),
      rookie: p.years_exp === 0,
      age: num(p.age),
      height: str(p.height),
      weight: str(p.weight),
      college: str(p.college),
      yearsExp: num(p.years_exp),
      jersey: num(p.number),
      depthChartOrder: num(p.depth_chart_order),
      depthChartPosition: str(p.depth_chart_position),
      status: str(p.status),
      injuryBodyPart: str(p.injury_body_part),
      injuryNotes: str(p.injury_notes),
      injuryStartDate: str(p.injury_start_date),
      newsUpdated: num(p.news_updated),
    };
    if (position === "QB" && p.depth_chart_order === 1 && p.team) {
      const qbName = p.full_name ?? `${p.first_name ?? ""} ${p.last_name ?? ""}`;
      if (qbName.trim()) {
        qbStarters[p.team.toUpperCase()] = {
          name: qbName.trim(),
          team: p.team.toUpperCase(),
          yearsExp: num(p.years_exp),
          rookie: p.years_exp === 0,
        };
      }
    }

    if (position === "DEF") {
      if (p.team) index[joinKey("", "DEF", p.team)] = entry;
    } else {
      const name = p.full_name ?? `${p.first_name ?? ""} ${p.last_name ?? ""}`;
      if (name.trim()) index[joinKey(name, position, p.team ?? "")] = entry;

      // Anyone on an NFL roster is draftable. Players without a team are
      // free agents and retirees — thousands of them, none worth listing.
      // Non-Active statuses (IR, PUP) stay in: they still get drafted late,
      // and the board shows the status alongside the name.
      if (p.team && DEEP_POSITIONS.has(position) && name.trim()) {
        deep.push({
          id: id,
          name: name.trim(),
          position,
          team: p.team.toUpperCase(),
          sleeperId: id,
          rookie: p.years_exp === 0,
          injuryStatus: entry.injuryStatus,
          status: entry.status,
          depthChartOrder: entry.depthChartOrder,
        });
      }
    }
  }
  deep.sort((a, b) => a.name.localeCompare(b.name));
  return { index, qbStarters, deep };
}

// Two-layer cache.
//
// L1 is the module-level Map below: free, but dies with the serverless
// instance. L2 is the Next data cache, which persists across instances *and*
// deployments — so a cold start reads back a ~0.5MB JSON entry instead of
// re-downloading the ~10MB upstream file.
//
// Caching this feed hard is safe precisely because it is bio / depth-chart /
// id data that barely moves. Fast-moving injury status deliberately does NOT
// come from here — see `@/lib/injuries`, cached for minutes rather than hours.

const L1_TTL_MS = 60 * 60 * 1000; // 1h — bounds staleness inside a warm instance

interface CachedSnapshot {
  index: Map<string, SleeperEntry>;
  qbStarters: Record<string, QbStarter>;
  deep: DeepPlayer[];
}

const EMPTY: CachedSnapshot = { index: new Map(), qbStarters: {}, deep: [] };

let cache: { at: number; snapshot: CachedSnapshot } | null = null;
let inFlight: Promise<CachedSnapshot> | null = null;

// Uncached fetch + trim. Throws on failure so a bad result is never cached.
async function fetchSleeperRecord(): Promise<SleeperSnapshot> {
  const res = await fetch(SLEEPER_URL, {
    headers: { Accept: "application/json" },
    cache: "no-store", // L2 is what persists this, not the HTTP cache
  });
  if (!res.ok) throw new Error(`Sleeper ${res.status}`);
  const raw = (await res.json()) as Record<string, SleeperPlayer>;
  return buildSnapshot(raw);
}

// L2. `unstable_cache` values must be JSON-serializable, which is why the
// cached shape is a Record and the Map conversion happens on the way out.
const loadSleeperRecord = unstable_cache(
  fetchSleeperRecord,
  ["sleeper-players-v3"],
  { revalidate: TTL_MS / 1000, tags: ["sleeper-players"] },
);

export async function getSleeperSnapshot(): Promise<CachedSnapshot> {
  const now = Date.now();
  if (cache && now - cache.at < L1_TTL_MS) return cache.snapshot;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const raw = await loadSleeperRecord();
      const snapshot: CachedSnapshot = {
        index: new Map(Object.entries(raw.index)),
        qbStarters: raw.qbStarters,
        deep: raw.deep ?? [],
      };
      cache = { at: Date.now(), snapshot };
      return snapshot;
    } catch {
      // On failure keep serving any prior (stale) snapshot; otherwise empty.
      return cache?.snapshot ?? EMPTY;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export async function getSleeperIndex(): Promise<Map<string, SleeperEntry>> {
  return (await getSleeperSnapshot()).index;
}
