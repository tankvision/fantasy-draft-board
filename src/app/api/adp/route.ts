import type { NextRequest } from "next/server";
import type { Player, Position, ScoringFormat } from "@/lib/types";
import type { DeepPlayer, QbStarter } from "@/lib/sleeper";
import { getSleeperSnapshot, joinKey } from "@/lib/sleeper";
import {
  getProjections,
  getSeasonStats,
  pointsFor,
  posRankFor,
  snapShare,
} from "@/lib/stats";
import { getInjuryIndex } from "@/lib/injuries";

// Proxies the Fantasy Football Calculator ADP API (free, no key) so the browser
// never hits it directly (avoids CORS) and responses can be cached server-side.
//
// Upstream: https://fantasyfootballcalculator.com/api/v1/adp/{format}?teams={n}&year={yyyy}

const VALID_FORMATS: ScoringFormat[] = ["standard", "ppr", "half-ppr", "2qb"];
const VALID_TEAMS = new Set([8, 10, 12, 14]);

// FFC uses "PK" for kickers; normalize to "K". Everything else passes through.
function normalizePosition(raw: string): Position | null {
  const p = raw?.toUpperCase();
  if (p === "PK") return "K";
  if (p === "QB" || p === "RB" || p === "WR" || p === "TE" || p === "K" || p === "DEF") {
    return p;
  }
  return null;
}

interface FfcPlayer {
  player_id: number | string;
  name: string;
  position: string;
  team: string;
  adp: number;
  adp_formatted?: string;
  times_drafted?: number;
  high?: number;
  low?: number;
  stdev?: number;
  bye?: number | string | null;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const format = (params.get("format") ?? "ppr") as ScoringFormat;
  const teams = Number(params.get("teams") ?? "12");
  const year = Number(params.get("year") ?? new Date().getFullYear());
  // Draft-night escape hatch: bypass the injury cache entirely.
  const fresh = params.get("fresh") === "1";

  if (!VALID_FORMATS.includes(format)) {
    return Response.json({ error: `Invalid format: ${format}` }, { status: 400 });
  }
  if (!VALID_TEAMS.has(teams)) {
    return Response.json({ error: `Invalid teams: ${teams}` }, { status: 400 });
  }

  const upstream = `https://fantasyfootballcalculator.com/api/v1/adp/${format}?teams=${teams}&year=${year}`;

  let res: Response;
  try {
    res = await fetch(upstream, {
      headers: { Accept: "application/json" },
      // Cache upstream for an hour; ADP shifts slowly relative to a draft.
      next: { revalidate: 3600 },
    });
  } catch {
    return Response.json({ error: "Failed to reach ADP provider" }, { status: 502 });
  }

  if (!res.ok) {
    return Response.json(
      { error: `ADP provider returned ${res.status}` },
      { status: 502 },
    );
  }

  const data = (await res.json()) as { players?: FfcPlayer[]; meta?: unknown };
  const raw = Array.isArray(data.players) ? data.players : [];

  // Normalize into partial Players; derived ranks/tiers/value are client-side.
  type ApiPlayer = Omit<Player, "overallRank" | "posRank" | "tier" | "value">;
  const players: ApiPlayer[] = raw
    .map((p) => {
      const position = normalizePosition(p.position);
      if (!position) return null;
      const byeNum = p.bye == null || p.bye === "" ? null : Number(p.bye);
      return {
        id: String(p.player_id),
        name: p.name,
        position,
        team: p.team ?? "FA",
        adp: Number(p.adp),
        adpFormatted: p.adp_formatted ?? String(p.adp),
        bye: Number.isFinite(byeNum as number) ? (byeNum as number) : null,
        stdev: Number(p.stdev ?? 0),
        high: Number(p.high ?? 0),
        low: Number(p.low ?? 0),
        timesDrafted: Number(p.times_drafted ?? 0),
      };
    })
    .filter((p): p is ApiPlayer => p !== null)
    .sort((a, b) => a.adp - b.adp);

  // Best-effort Sleeper enrichment (injury status, headshot id, rookie flag).
  // Never let it break the board.
  let qbStarters: Record<string, QbStarter> = {};
  let deepPlayers: DeepPlayer[] = [];
  try {
    const { index, qbStarters: starters, deep } = await getSleeperSnapshot();
    qbStarters = starters;
    deepPlayers = deep;
    if (index.size > 0) {
      for (const p of players) {
        const hit = index.get(joinKey(p.name, p.position, p.team));
        if (!hit) continue;
        if (hit.injuryStatus) p.injuryStatus = hit.injuryStatus;
        p.sleeperId = hit.sleeperId;
        p.rookie = hit.rookie;
        // Richer detail for the peek view (only set when present).
        p.age = hit.age;
        p.height = hit.height;
        p.weight = hit.weight;
        p.college = hit.college;
        p.yearsExp = hit.yearsExp;
        p.jersey = hit.jersey;
        p.depthChartOrder = hit.depthChartOrder;
        p.depthChartPosition = hit.depthChartPosition;
        p.status = hit.status;
        p.injuryBodyPart = hit.injuryBodyPart;
        p.injuryNotes = hit.injuryNotes;
        p.injuryStartDate = hit.injuryStartDate;
        p.newsUpdated = hit.newsUpdated;
      }
    }
  } catch {
    // ignore — players simply carry no enrichment
  }

  // Best-effort production stats (last season) + projections (this season),
  // joined by Sleeper id. Team defenses are keyed `TEAM_XXX` in the stat feeds.
  try {
    const [lastStats, proj] = await Promise.all([
      getSeasonStats(year - 1),
      getProjections(year),
    ]);
    if (lastStats.size > 0 || proj.size > 0) {
      for (const p of players) {
        if (!p.sleeperId) continue;
        const statKey =
          p.position === "DEF" ? `TEAM_${p.team.toUpperCase()}` : p.sleeperId;
        const last = lastStats.get(statKey);
        if (last) {
          p.lastPts = pointsFor(last, format);
          p.lastGames = last.gp;
          p.lastPosRank = posRankFor(last, format);
          p.snapShare = snapShare(last);
        }
        const pr = proj.get(statKey);
        if (pr) {
          p.projPts = pointsFor(pr, format);
          p.projGames = pr.gp;
        }
      }
    }
  } catch {
    // ignore — players simply carry no stats
  }

  // Live injury overlay (ESPN). Applied last so it wins over Sleeper's status,
  // which rides on a feed cached for hours. Best-effort like everything else.
  let injuryUpdatedAt: string | null = null;
  try {
    const injuries = await getInjuryIndex({ fresh });
    if (injuries.size > 0) {
      injuryUpdatedAt = new Date().toISOString();
      for (const p of players) {
        if (p.position === "DEF") continue;
        const hit = injuries.get(joinKey(p.name, p.position, p.team));
        if (!hit) continue; // no ESPN record — keep whatever Sleeper said
        // `null` means ESPN explicitly lists them Active: clear a stale status.
        p.injuryStatus = hit.status ?? undefined;
        p.injuryComment = hit.comment;
        p.injuryUpdated = hit.updated;
      }
    }
  } catch {
    // ignore — players keep their Sleeper-derived status
  }

  // Everyone on an NFL roster who isn't already in the ADP pool. Ids are
  // namespaced because FFC and Sleeper both use bare numeric strings and would
  // otherwise collide — a collision here would silently alias two players.
  const inPool = new Set(players.map((p) => joinKey(p.name, p.position, p.team)));
  const deep = deepPlayers
    .filter((d) => !inPool.has(joinKey(d.name, d.position, d.team)))
    .map((d) => ({ ...d, id: `sl:${d.sleeperId}` }));

  return Response.json({
    players,
    deep,
    meta: data.meta ?? null,
    injuryUpdatedAt,
    // League-wide, not limited to the draftable pool — some starters fall
    // outside it, and their pass catchers still need the signal.
    qbStarters,
  });
}
