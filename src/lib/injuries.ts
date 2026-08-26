import { unstable_cache } from "next/cache";

import type { InjuryStatus } from "@/lib/types";
import { joinKey } from "@/lib/names";

// Live injury status from ESPN's public feed.
//
// Why a second source when Sleeper already carries `injury_status`: freshness.
// The Sleeper players feed is ~10MB and is cached hard (see `@/lib/sleeper`)
// because it is mostly static bio and depth-chart data. Injury status is the
// opposite — it moves hourly on a draft day — so it gets its own feed on a
// short TTL. ESPN's is well suited to that: it is live-timestamped and, once
// the very long `longComment` field is dropped, compacts to ~130KB.
//
// It also carries a reporter one-liner per player, which is far more useful at
// the board than a bare "Q".
//
// Best-effort throughout: any failure degrades to "no injury overlay", never an
// error, exactly like the other enrichment sources.

const ESPN_URL =
  "https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries";

// Short by design — this is the feed that has to be current mid-draft.
const REVALIDATE_S = 600; // 10 minutes
const L1_TTL_MS = 60 * 1000; // 1 minute

const COMMENT_MAX = 300;

export interface InjuryEntry {
  // `null` means ESPN explicitly lists the player as Active. That is real
  // information — it should clear a stale status, not be treated as "unknown".
  status: InjuryStatus | null;
  comment?: string;
  updated?: string; // ISO timestamp of the report
}

interface EspnAthlete {
  displayName?: string | null;
  position?: { abbreviation?: string | null } | null;
}

interface EspnInjury {
  status?: string | null;
  date?: string | null;
  shortComment?: string | null;
  athlete?: EspnAthlete | null;
}

interface EspnTeam {
  injuries?: EspnInjury[] | null;
}

interface EspnResponse {
  injuries?: EspnTeam[] | null;
}

// ESPN's status strings -> our union. `Active` maps to an explicit null.
function normalizeStatus(raw: string | null | undefined): InjuryStatus | null | undefined {
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  const s = raw.trim().toLowerCase();
  if (s === "active") return null;
  if (s.startsWith("q")) return "Questionable";
  if (s.startsWith("d")) return "Doubtful";
  if (s === "out") return "Out";
  if (s.includes("injured reserve") || s === "ir") return "IR";
  if (s.includes("physically unable") || s === "pup") return "PUP";
  if (s.startsWith("sus")) return "Sus";
  if (s.startsWith("cov")) return "COV";
  return undefined;
}

// ESPN uses PK for kickers, matching the ADP route's own normalization.
function normalizePosition(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const p = raw.toUpperCase();
  return p === "PK" ? "K" : p;
}

function compact(data: EspnResponse): Record<string, InjuryEntry> {
  const out: Record<string, InjuryEntry> = {};
  for (const team of data.injuries ?? []) {
    for (const inj of team.injuries ?? []) {
      const name = inj.athlete?.displayName;
      const position = normalizePosition(inj.athlete?.position?.abbreviation);
      if (!name || !position) continue;

      const status = normalizeStatus(inj.status);
      if (status === undefined) continue; // unrecognized — leave the player alone

      const entry: InjuryEntry = { status };
      const comment = inj.shortComment?.trim();
      if (comment) entry.comment = comment.slice(0, COMMENT_MAX);
      if (inj.date) entry.updated = inj.date;

      // Team is irrelevant here: joinKey uses name+position for non-DEF, which
      // sidesteps abbreviation mismatches between providers. Team defenses
      // never appear in this feed.
      out[joinKey(name, position, "")] = entry;
    }
  }
  return out;
}

// Uncached fetch + compact. Throws on failure so nothing bad gets cached.
async function fetchInjuryRecord(): Promise<Record<string, InjuryEntry>> {
  const res = await fetch(ESPN_URL, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`ESPN ${res.status}`);
  return compact((await res.json()) as EspnResponse);
}

const loadInjuryRecord = unstable_cache(fetchInjuryRecord, ["espn-injuries-v1"], {
  revalidate: REVALIDATE_S,
  tags: ["injuries"],
});

let cache: { at: number; index: Map<string, InjuryEntry> } | null = null;

/**
 * Injury overlay keyed by `joinKey(name, position, "")`.
 *
 * Pass `fresh` to bypass both cache layers entirely — that is what the board's
 * "Refresh injuries" button uses, so a draft-night refresh is guaranteed to hit
 * ESPN rather than quietly returning a cached copy.
 */
export async function getInjuryIndex(
  { fresh = false }: { fresh?: boolean } = {},
): Promise<Map<string, InjuryEntry>> {
  try {
    if (fresh) {
      const index = new Map(Object.entries(await fetchInjuryRecord()));
      cache = { at: Date.now(), index };
      return index;
    }
    if (cache && Date.now() - cache.at < L1_TTL_MS) return cache.index;
    const index = new Map(Object.entries(await loadInjuryRecord()));
    cache = { at: Date.now(), index };
    return index;
  } catch {
    // Keep serving any prior index; otherwise no overlay at all.
    return cache?.index ?? new Map<string, InjuryEntry>();
  }
}
