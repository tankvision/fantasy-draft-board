// The bundled ADSO cheat sheet.
//
// `src/data/adso.json` is generated from the workbook in `inspo/` by
// `node scripts/extract-adso.mjs` — see that script for the sheet layout. It
// ships with the app so the board has real values on first load, with no
// manual CSV import. An imported sheet still wins over it (see store.tsx).

import raw from "@/data/adso.json";
import type { ImportedSheet, SheetRow } from "@/lib/sheet";
import type { Position, ScoringFormat } from "@/lib/types";

export interface AdsoPlayer {
  name: string;
  position: string;
  team: string;
  bye: number | null;
  value: number; // VAL: projected points over this position's baseline
  vrk: string | null; // overall value rank as round.pick; null for K/DST
  ecr: string | null; // FantasyPros consensus rank as round.pick
  ps: number | null; // positional scarcity, 0-100
  posRank: number; // rank within position, by value
  teamPosRank: number; // rank within their own team, by value
  tier: number | null; // standard-deviation tier within position
}

export interface AdsoBundle {
  source: string; // originating workbook filename
  sheetDate: string | null; // MM-DD-YYYY as printed on the sheet
  generatedAt: string;
  league: {
    teams: number | null;
    roster: Record<string, number>;
    // Rank at which each position's VAL crosses zero — replacement level,
    // taken straight from the sheet header rather than re-derived.
    baseline: Record<string, number>;
  };
  scoring: { format: ScoringFormat | null; ppr: number | null };
  players: AdsoPlayer[];
}

export const ADSO = raw as AdsoBundle;

// Replacement-level rank per position, keyed the way the app names positions.
export const ADSO_BASELINE: Partial<Record<Position, number>> = {
  QB: ADSO.league.baseline.QB,
  RB: ADSO.league.baseline.RB,
  WR: ADSO.league.baseline.WR,
  TE: ADSO.league.baseline.TE,
  K: ADSO.league.baseline.K,
  DEF: ADSO.league.baseline.DST,
};

// The league the sheet's values were computed for. VAL is only meaningful
// against these settings, so the board compares them to the user's and warns.
export const ADSO_LEAGUE = {
  teams: ADSO.league.teams,
  format: ADSO.scoring.format,
  roster: {
    QB: ADSO.league.roster.QB ?? 1,
    RB: ADSO.league.roster.RB ?? 2,
    WR: ADSO.league.roster.WR ?? 2,
    TE: ADSO.league.roster.TE ?? 1,
    FLEX: ADSO.league.roster.RB_WR_TE ?? 1,
    K: ADSO.league.roster.K ?? 1,
    DEF: ADSO.league.roster.DST ?? 1,
    BENCH: ADSO.league.roster.BENCH ?? 6,
  },
} as const;

// Human-readable date for the sheet ("08-27-2026" -> "Aug 27").
export function adsoLabel(): string {
  const d = ADSO.sheetDate;
  if (!d) return ADSO.source;
  const [mm, dd] = d.split("-");
  const month = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ][Number(mm) - 1];
  return month ? `${month} ${Number(dd)}` : d;
}

function toRow(p: AdsoPlayer): SheetRow {
  return {
    name: p.name,
    position: p.position,
    team: p.team,
    bye: p.bye ?? undefined,
    tier: p.tier ?? undefined,
    value: p.value,
    vrk: p.vrk ?? undefined,
    ecrPick: p.ecr ?? undefined,
    ps: p.ps ?? undefined,
    posRank: p.posRank,
    teamPosRank: p.teamPosRank,
  };
}

// The bundled sheet in the same shape an imported CSV produces, so everything
// downstream treats the two identically.
export const ADSO_SHEET: ImportedSheet = {
  fileName: `${ADSO.source} (bundled)`,
  importedAt: Date.parse(ADSO.generatedAt) || 0,
  mapping: {},
  bundled: true,
  rows: ADSO.players.map(toRow),
};
