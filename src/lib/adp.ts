import type { LeagueSettings, Player, Position } from "@/lib/types";
import type { QbStarter } from "@/lib/sleeper";
import { POSITIONS } from "@/lib/types";
import { attachValue } from "@/lib/value";

// The API returns everything except the client-derived ranking fields.
// `injuryStatus` (optional) is already attached server-side by the enrichment.
type RawPlayer = Omit<Player, "overallRank" | "posRank" | "tier" | "value">;

// A tier break is declared when the ADP gap to the next player at the same
// position exceeds this many picks. Purely a heuristic for grouping the board.
const TIER_GAP = 8;

// Assign posRank and tier within each position (players already sorted by ADP).
function withDerivedRanks(raw: RawPlayer[]): Player[] {
  const byPos: Record<Position, RawPlayer[]> = {
    QB: [],
    RB: [],
    WR: [],
    TE: [],
    K: [],
    DEF: [],
  };
  for (const p of raw) byPos[p.position].push(p);

  const derived = new Map<string, { posRank: number; tier: number }>();
  for (const pos of POSITIONS) {
    const list = byPos[pos]; // already ADP-sorted from the API
    let tier = 1;
    for (let i = 0; i < list.length; i++) {
      if (i > 0 && list[i].adp - list[i - 1].adp > TIER_GAP) tier += 1;
      derived.set(list[i].id, { posRank: i + 1, tier });
    }
  }

  return raw.map((p, i) => ({
    ...p,
    overallRank: i + 1,
    posRank: derived.get(p.id)?.posRank ?? 0,
    tier: derived.get(p.id)?.tier ?? 1,
    value: 0, // filled in by attachValue once settings are known
  }));
}

export interface FetchPlayersResult {
  players: Player[];
  injuryUpdatedAt: string | null;
  qbStarters: Record<string, QbStarter>;
}

export async function fetchPlayers(
  settings: LeagueSettings,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<FetchPlayersResult> {
  const qs = new URLSearchParams({
    format: settings.format,
    teams: String(settings.teams),
    year: String(settings.year),
  });
  // Forces the server to bypass its injury cache (draft-night refresh).
  if (fresh) qs.set("fresh", "1");

  const res = await fetch(`/api/adp?${qs.toString()}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Failed to load players (${res.status})`);
  }
  const data = (await res.json()) as {
    players: RawPlayer[];
    injuryUpdatedAt?: string | null;
    qbStarters?: Record<string, QbStarter>;
  };
  return {
    players: attachValue(withDerivedRanks(data.players ?? []), settings),
    injuryUpdatedAt: data.injuryUpdatedAt ?? null,
    qbStarters: data.qbStarters ?? {},
  };
}
