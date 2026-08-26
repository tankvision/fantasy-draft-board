import { unstable_cache } from "next/cache";

import type { ScoringFormat } from "@/lib/types";

// Server-side Sleeper stats + projections enrichment. Both endpoints are large
// (~8–9k entries) and keyed by the same player_id we already carry as
// `sleeperId`, so we fetch each at most a couple of times a day per process and
// keep a compact module-level index. Everything here is best-effort: any
// failure degrades to "no stats", never an error.

const TTL_MS = 12 * 60 * 60 * 1000; // 12h

// One compact record per player: all three scoring columns + games + finish,
// so a single cache serves any league format.
export interface StatLine {
  ptsPpr?: number;
  ptsHalf?: number;
  ptsStd?: number;
  gp?: number;
  offSnp?: number; // player offensive snaps
  tmOffSnp?: number; // team offensive snaps (denominator for snap share)
  posRankPpr?: number;
  posRankHalf?: number;
  posRankStd?: number;
}

interface SleeperStat {
  pts_ppr?: number | null;
  pts_half_ppr?: number | null;
  pts_std?: number | null;
  gp?: number | null;
  off_snp?: number | null;
  tm_off_snp?: number | null;
  pos_rank_ppr?: number | null;
  pos_rank_half_ppr?: number | null;
  pos_rank_std?: number | null;
}

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function compact(raw: Record<string, SleeperStat>): Record<string, StatLine> {
  const map: Record<string, StatLine> = {};
  for (const [id, s] of Object.entries(raw)) {
    if (!s) continue;
    const line: StatLine = {
      ptsPpr: num(s.pts_ppr),
      ptsHalf: num(s.pts_half_ppr),
      ptsStd: num(s.pts_std),
      gp: num(s.gp),
      offSnp: num(s.off_snp),
      tmOffSnp: num(s.tm_off_snp),
      posRankPpr: num(s.pos_rank_ppr),
      posRankHalf: num(s.pos_rank_half_ppr),
      posRankStd: num(s.pos_rank_std),
    };
    // Skip players with no fantasy output at all (keeps the map lean).
    if (line.ptsPpr === undefined && line.ptsHalf === undefined && line.ptsStd === undefined)
      continue;
    map[id] = line;
  }
  return map;
}

// Two-layer cache, same shape as `@/lib/sleeper`: an L1 module-level Map that
// dies with the instance, backed by the Next data cache so a cold start reads a
// compact entry instead of re-pulling the ~2.7MB upstream feeds. Season stats
// and projections are settled historical data, so a long TTL is safe.

const L1_TTL_MS = 60 * 60 * 1000; // 1h

const caches = new Map<string, { at: number; index: Map<string, StatLine> }>();
const inFlight = new Map<string, Promise<Map<string, StatLine>>>();

// Uncached fetch + compact. Throws on failure so nothing bad gets cached.
async function fetchStatRecord(url: string): Promise<Record<string, StatLine>> {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Sleeper ${res.status}`);
  return compact((await res.json()) as Record<string, SleeperStat>);
}

// One cached loader per URL, memoized so the wrapper isn't rebuilt per call.
const loaders = new Map<string, () => Promise<Record<string, StatLine>>>();

function loaderFor(url: string): () => Promise<Record<string, StatLine>> {
  let fn = loaders.get(url);
  if (!fn) {
    fn = unstable_cache(() => fetchStatRecord(url), ["sleeper-stats-v1", url], {
      revalidate: TTL_MS / 1000,
      tags: ["sleeper-stats"],
    });
    loaders.set(url, fn);
  }
  return fn;
}

async function load(url: string): Promise<Map<string, StatLine>> {
  const now = Date.now();
  const cached = caches.get(url);
  if (cached && now - cached.at < L1_TTL_MS) return cached.index;
  const pending = inFlight.get(url);
  if (pending) return pending;

  const p = (async () => {
    try {
      const index = new Map(Object.entries(await loaderFor(url)()));
      caches.set(url, { at: Date.now(), index });
      return index;
    } catch {
      return caches.get(url)?.index ?? new Map<string, StatLine>();
    } finally {
      inFlight.delete(url);
    }
  })();

  inFlight.set(url, p);
  return p;
}

export function getSeasonStats(year: number): Promise<Map<string, StatLine>> {
  return load(`https://api.sleeper.app/v1/stats/nfl/regular/${year}`);
}

export function getProjections(year: number): Promise<Map<string, StatLine>> {
  return load(`https://api.sleeper.app/v1/projections/nfl/regular/${year}`);
}

// Fraction of team offensive snaps played, 0..1. The best available "is this
// player actually on the field" signal, and it costs no extra request.
export function snapShare(line: StatLine): number | undefined {
  if (!line.offSnp || !line.tmOffSnp) return undefined;
  return Math.min(1, line.offSnp / line.tmOffSnp);
}

// Points for the league's scoring format (2QB/superflex uses PPR scoring).
export function pointsFor(line: StatLine, format: ScoringFormat): number | undefined {
  switch (format) {
    case "standard":
      return line.ptsStd;
    case "half-ppr":
      return line.ptsHalf;
    default:
      return line.ptsPpr;
  }
}

// Positional finish for the league's scoring format.
export function posRankFor(line: StatLine, format: ScoringFormat): number | undefined {
  switch (format) {
    case "standard":
      return line.posRankStd;
    case "half-ppr":
      return line.posRankHalf;
    default:
      return line.posRankPpr;
  }
}
