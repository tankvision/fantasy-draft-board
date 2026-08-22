import type { InjuryRisk, Player } from "@/lib/types";
import type { ParsedCsv } from "@/lib/csv";
import { normalizeName } from "@/lib/sleeper";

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
}

export interface ImportedSheet {
  fileName: string;
  importedAt: number;
  mapping: Partial<Record<FieldKey, string>>; // field -> CSV header
  rows: SheetRow[];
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

// Count how many sheet rows match the current player pool (for import preview).
export function countMatches(rows: SheetRow[], players: Player[]): number {
  const pool = new Set(players.map((p) => normalizeName(p.name)));
  let matched = 0;
  for (const r of rows) if (pool.has(normalizeName(r.name))) matched += 1;
  return matched;
}

// Attach sheet fields onto matched players (by normalized name). Returns a new
// array plus how many players were enriched.
export function mergeSheet(
  players: Player[],
  sheet: ImportedSheet,
): { players: Player[]; matched: number } {
  const byName = new Map<string, SheetRow>();
  for (const r of sheet.rows) byName.set(normalizeName(r.name), r);

  let matched = 0;
  const merged = players.map((p) => {
    const row = byName.get(normalizeName(p.name));
    if (!row) return p;
    matched += 1;
    return {
      ...p,
      sheetValue: row.value,
      sheetTier: row.tier,
      sheetAdp: row.adp,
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
