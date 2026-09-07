// Core domain types for the draft board.

import { ADSO_LEAGUE } from "@/lib/adso";
import type { ImportedSheet } from "@/lib/sheet";

export type Position = "QB" | "RB" | "WR" | "TE" | "K" | "DEF";

// Fantasy Football Calculator scoring formats (map directly to the API path).
export type ScoringFormat = "standard" | "ppr" | "half-ppr" | "2qb";

// Normalized injury status sourced from Sleeper enrichment.
export type InjuryStatus =
  | "Questionable"
  | "Doubtful"
  | "Out"
  | "IR"
  | "PUP"
  | "Sus"
  | "COV";

// Categorical injury-risk rating sourced from an imported cheat sheet.
export type InjuryRisk = "Low" | "Medium" | "High" | "VeryHigh";

export const SCORING_LABELS: Record<ScoringFormat, string> = {
  ppr: "PPR",
  "half-ppr": "Half-PPR",
  standard: "Standard",
  "2qb": "Superflex / 2QB",
};

// A player after normalization + derived ranking fields.
export interface Player {
  id: string;
  name: string;
  position: Position;
  team: string;
  adp: number;
  adpFormatted: string;
  bye: number | null;
  stdev: number;
  high: number;
  low: number;
  timesDrafted: number;
  injuryStatus?: InjuryStatus; // live from ESPN, falling back to Sleeper
  injuryComment?: string; // reporter one-liner from ESPN (best-effort)
  injuryUpdated?: string; // ISO timestamp of that report
  sleeperId?: string; // Sleeper player id (for headshots)
  rookie?: boolean; // years_exp === 0, or from imported sheet
  // On an NFL roster but outside the ADP pool — reachable only through search,
  // and carrying no ADP, value, or projections. See `deepPlayers` in store.tsx.
  deep?: boolean;

  // Richer Sleeper detail for the "peek" view (all optional / best-effort).
  age?: number;
  height?: string; // as Sleeper provides (e.g. "72" inches or "6'0")
  weight?: string; // as Sleeper provides (lbs)
  college?: string;
  yearsExp?: number;
  jersey?: number;
  depthChartOrder?: number; // 1 = starter
  depthChartPosition?: string;
  status?: string; // Active | Injured Reserve | PUP | …
  injuryBodyPart?: string;
  injuryNotes?: string;
  injuryStartDate?: string;
  newsUpdated?: number; // ms timestamp of last Sleeper news update

  // Production: last season actual + this season projection (format-correct
  // fantasy points), from Sleeper stats/projections. All best-effort.
  lastPts?: number; // last season total fantasy points
  lastGames?: number; // last season games played
  lastPosRank?: number; // last season positional finish (e.g. 8 -> RB8)
  projPts?: number; // this season projected fantasy points
  projGames?: number; // this season projected games
  snapShare?: number; // last season share of team offensive snaps, 0..1
  overallRank: number; // 1-based rank across all players by ADP
  posRank: number; // 1-based rank within position (e.g. WR5 -> 5)
  tier: number; // tier within position, derived from ADP gaps
  value: number; // ADP-based VBD: replacement ADP - player ADP (higher = better)

  // Optional fields merged from a cheat sheet (best-effort by name).
  sheetValue?: number;
  sheetTier?: number;
  sheetAdp?: number;
  // Pre-formatted as round.pick by the sheet itself — not re-derived, so they
  // stay consistent with the printed sheet the user is drafting from.
  sheetVrk?: string;
  sheetEcr?: string;
  sheetPs?: number; // positional scarcity, 0-100
  sheetPosRank?: number; // rank within position, by value
  sheetTeamPosRank?: number; // rank within their own team, by value
  ecr?: number;
  floor?: number;
  avg?: number;
  ceiling?: number;
  injuryRisk?: InjuryRisk;
}

// Roster construction for a league.
export interface RosterSlots {
  QB: number;
  RB: number;
  WR: number;
  TE: number;
  FLEX: number; // RB/WR/TE
  K: number;
  DEF: number;
  BENCH: number;
}

export interface LeagueSettings {
  teams: number; // 8 | 10 | 12 | 14
  format: ScoringFormat;
  year: number;
  myTeamSlot: number; // 1-based draft position
  roster: RosterSlots;
}

// One made pick, in draft order. `teamIndex` is derived from snake order.
export interface DraftPick {
  playerId: string;
  pickNumber: number; // 1-based overall pick
  teamIndex: number; // 0-based team on the clock
}

// The mutable state of a single draft (persisted per profile).
export interface DraftState {
  picks: DraftPick[];
  queue: string[]; // player ids, in the user's target order
  sheet?: ImportedSheet | null; // imported cheat sheet for this league
}

export const EMPTY_DRAFT: DraftState = { picks: [], queue: [], sheet: null };

// A saved, named league configuration with its own in-progress draft.
export interface LeagueProfile {
  id: string;
  name: string;
  settings: LeagueSettings;
  draft: DraftState;
}

export const POSITIONS: Position[] = ["QB", "RB", "WR", "TE", "K", "DEF"];

// Taken from the bundled ADSO sheet rather than restated here, so the board's
// derived math agrees with the sheet's values out of the box and a new sheet
// drop can't leave the defaults describing the previous league.
export const DEFAULT_ROSTER: RosterSlots = { ...ADSO_LEAGUE.roster };

export const DEFAULT_SETTINGS: LeagueSettings = {
  teams: ADSO_LEAGUE.teams ?? 12,
  format: ADSO_LEAGUE.format ?? "half-ppr",
  year: new Date().getFullYear(),
  myTeamSlot: 1,
  roster: { ...DEFAULT_ROSTER },
};
