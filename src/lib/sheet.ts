import type { InjuryRisk, Player } from "@/lib/types";
import type { ParsedCsv } from "@/lib/csv";
import { joinKey, normalizeName } from "@/lib/names";

// The fields the board understands. `name` is required; everything else is
// optional and only applied when the imported sheet provides it.
export type FieldKey =
  | "name"
  | "position"
  | "team"
  | "bye"
  | "tier"
  | "value"
  | "floor"
  | "avg"
  | "ceiling"
  | "adp"
  | "ecr"
  | "injuryRisk"
  | "rookie";

export const FIELD_LABELS: Record<FieldKey, string> = {
  name: "Player name",
  position: "Position",
  team: "Team",
  bye: "Bye week",
  tier: "Tier",
  value: "Value",
  floor: "Floor pts",
  avg: "Avg pts",
  ceiling: "Ceiling pts",
  adp: "ADP",
  ecr: "ECR / Consensus",
  injuryRisk: "Injury risk",
  rookie: "Rookie (R/V)",
};

export const REQUIRED_FIELDS: FieldKey[] = ["name"];

// Lowercased substrings used to auto-guess which CSV column feeds which field.
// Order matters: earlier aliases win.
const HEADER_ALIASES: Record<FieldKey, string[]> = {
  name: ["player", "name"],
  position: ["pos"],
  team: ["team", "tm"],
  bye: ["bye", "/bw", "/b"],
  tier: ["tier"],
  value: ["value", "val", "snake"],
  floor: ["floor", "low"],
  avg: ["avg", "average", "proj", "mean", "pts/wk", "pts"],
  ceiling: ["ceiling", "ceil", "high", "upside"],
  adp: ["adp"],
  ecr: ["ecr", "consensus", "rank"],
  injuryRisk: ["injury", "risk"],
  rookie: ["v/r", "vrk", "rookie", "exp"],
};

export interface SheetRow {
  name: string;
  position?: string;
  team?: string;
  bye?: number;
  tier?: number;
  value?: number;
  floor?: number;
  avg?: number;
  ceiling?: number;
  adp?: number;
  ecr?: number;
  injuryRisk?: InjuryRisk;
  rookie?: boolean;

  // Fields the bundled ADSO sheet supplies that a hand-mapped CSV generally
  // won't. VRK/ECR arrive pre-formatted as round.pick ("2.05"), so they stay
  // strings rather than being re-derived from value.
  vrk?: string;
  ecrPick?: string;
  ps?: number; // positional scarcity, 0-100
  posRank?: number; // rank within position, by value
  teamPosRank?: number; // rank within their own team, by value
}

export interface ImportedSheet {
  fileName: string;
  importedAt: number;
  mapping: Partial<Record<FieldKey, string>>; // field -> CSV header
  rows: SheetRow[];
  bundled?: boolean; // true for the sheet that ships with the app
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9/]/g, "");
}

// Best-guess mapping from CSV headers to our fields.
export function guessMapping(
  headers: string[],
): Partial<Record<FieldKey, string>> {
  const mapping: Partial<Record<FieldKey, string>> = {};
  const used = new Set<string>();
  (Object.keys(HEADER_ALIASES) as FieldKey[]).forEach((field) => {
    for (const alias of HEADER_ALIASES[field]) {
      const na = normHeader(alias);
      const match = headers.find(
        (h) => !used.has(h) && normHeader(h).includes(na),
      );
      if (match) {
        mapping[field] = match;
        used.add(match);
        break;
      }
    }
  });
  return mapping;
}

function num(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^0-9.\-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export function normalizeInjuryRisk(raw?: string): InjuryRisk | undefined {
  if (!raw) return undefined;
  const s = raw.toLowerCase();
  if (s.includes("na") || s.trim() === "") return undefined;
  if (s.includes("very")) return "VeryHigh";
  if (s.includes("high")) return "High";
  if (s.includes("med")) return "Medium";
  if (s.includes("low")) return "Low";
  return undefined;
}

function parseRookie(raw?: string): boolean | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toLowerCase();
  if (s === "r" || s === "rookie" || s === "yes" || s === "true" || s === "1")
    return true;
  if (s === "v" || s === "vet" || s === "veteran" || s === "no" || s === "false")
    return false;
  return undefined;
}

// Build normalized SheetRows from parsed CSV + a field mapping.
export function buildRows(
  parsed: ParsedCsv,
  mapping: Partial<Record<FieldKey, string>>,
): SheetRow[] {
  const get = (row: Record<string, string>, field: FieldKey) => {
    const header = mapping[field];
    return header ? row[header] : undefined;
  };
  const out: SheetRow[] = [];
  for (const row of parsed.rows) {
    const name = get(row, "name")?.trim();
    if (!name) continue;
    out.push({
      name,
      position: get(row, "position")?.trim() || undefined,
      team: get(row, "team")?.trim() || undefined,
      bye: num(get(row, "bye")),
      tier: num(get(row, "tier")),
      value: num(get(row, "value")),
      floor: num(get(row, "floor")),
      avg: num(get(row, "avg")),
      ceiling: num(get(row, "ceiling")),
      adp: num(get(row, "adp")),
      ecr: num(get(row, "ecr")),
      injuryRisk: normalizeInjuryRisk(get(row, "injuryRisk")),
      rookie: parseRookie(get(row, "rookie")),
    });
  }
  return out;
}

// Key a sheet row for joining against the player pool. Defenses are keyed by
// team, because sheets and the ADP feed name them differently ("Houston Texans"
// vs "Houston Defense"); everyone else joins on name alone, since a sheet may
// not carry a position column at all.
function rowKeys(r: SheetRow): string[] {
  const keys = [normalizeName(r.name)];
  const pos = r.position?.trim().toUpperCase();
  if ((pos === "DEF" || pos === "DST" || pos === "D/ST") && r.team) {
    keys.push(joinKey(r.name, "DEF", r.team));
  }
  return keys;
}

function playerKeys(p: Player): string[] {
  const keys = [normalizeName(p.name)];
  if (p.position === "DEF") keys.push(joinKey(p.name, "DEF", p.team));
  return keys;
}

// Index sheet rows under every key they can be reached by.
function indexRows(rows: SheetRow[]): Map<string, SheetRow> {
  const m = new Map<string, SheetRow>();
  for (const r of rows) for (const k of rowKeys(r)) m.set(k, r);
  return m;
}

// Count how many sheet rows match the current player pool (for import preview).
export function countMatches(rows: SheetRow[], players: Player[]): number {
  const byKey = indexRows(rows);
  let matched = 0;
  for (const p of players) if (playerKeys(p).some((k) => byKey.has(k))) matched += 1;
  return matched;
}

// Attach sheet fields onto matched players (by normalized name). Returns a new
// array plus how many players were enriched.
export function mergeSheet(
  players: Player[],
  sheet: ImportedSheet,
): { players: Player[]; matched: number } {
  const byKey = indexRows(sheet.rows);

  let matched = 0;
  const merged = players.map((p) => {
    const key = playerKeys(p).find((k) => byKey.has(k));
    const row = key ? byKey.get(key) : undefined;
    if (!row) return p;
    matched += 1;
    return {
      ...p,
      sheetValue: row.value,
      sheetTier: row.tier,
      sheetAdp: row.adp,
      sheetVrk: row.vrk,
      sheetEcr: row.ecrPick,
      sheetPs: row.ps,
      sheetPosRank: row.posRank,
      sheetTeamPosRank: row.teamPosRank,
      ecr: row.ecr,
      floor: row.floor,
      avg: row.avg,
      ceiling: row.ceiling,
      injuryRisk: row.injuryRisk,
      rookie: row.rookie ?? p.rookie,
    };
  });
  return { players: merged, matched };
}
