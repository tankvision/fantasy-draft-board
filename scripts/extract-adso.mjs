// Extracts the `Positional_VAL` sheet of an ADSO workbook into src/data/adso.json.
//
// Usage: node scripts/extract-adso.mjs [inspo/ADSO-MM.DD.YYYY.xlsx]
//        (defaults to the newest ADSO-*.xlsx in inspo/)
//
// Deliberately dependency-free, like the rest of this repo: an .xlsx is a ZIP
// of XML, and we only need the shared strings plus one sheet's cached values.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------- ZIP reader

// Locate the End Of Central Directory record and walk its file headers. Only
// stored (0) and deflated (8) entries occur in an .xlsx.
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 65558; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a zip file (no EOCD record)");

  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map();

  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Bad central directory");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);

    // The local header repeats name/extra with its own lengths.
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const start = localOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + compSize);

    files.set(name, method === 0 ? raw : inflateRawSync(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

// ---------------------------------------------------------------- XML bits

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(s) {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, (m, e) => {
    if (e[0] === "#") {
      const hex = e[1] === "x" || e[1] === "X";
      return String.fromCodePoint(parseInt(hex ? e.slice(2) : e.slice(1), hex ? 16 : 10));
    }
    return ENTITIES[e] ?? m;
  });
}

// An <si> may hold several <t> runs (rich text); concatenate them.
function sharedStrings(xml) {
  if (!xml) return [];
  return xml
    .toString("utf8")
    .split("<si>")
    .slice(1)
    .map((si) => {
      let out = "";
      for (const m of si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) out += m[1];
      return decode(out);
    });
}

function colIndex(ref) {
  let n = 0;
  for (const ch of ref.match(/^[A-Z]+/)[0]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

// Sheet -> array of rows, each a dense array of cell strings.
function sheetRows(xml, strings) {
  const rows = [];
  for (const row of xml.toString("utf8").matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = new Map();
    // Style-only cells are self-closing (`<c r="A7" s="1"/>`). They must be
    // matched explicitly — otherwise the body capture runs past them and every
    // column after the first blank shifts left.
    for (const c of row[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, ref, attrs, body] = c;
      if (body === undefined) continue; // self-closing: no value
      const type = /t="([^"]+)"/.exec(attrs)?.[1];
      let value;
      if (type === "inlineStr") {
        value = "";
        for (const t of body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) value += t[1];
        value = decode(value);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        if (v === undefined) continue;
        value = type === "s" ? strings[Number(v)] : decode(v);
      }
      cells.set(colIndex(ref), value ?? "");
    }
    const width = cells.size ? Math.max(...cells.keys()) + 1 : 0;
    rows.push(Array.from({ length: width }, (_, i) => cells.get(i) ?? ""));
  }
  return rows;
}

function openSheet(files, wanted) {
  const wb = files.get("xl/workbook.xml").toString("utf8");
  const rels = files.get("xl/_rels/workbook.xml.rels").toString("utf8");

  const target = new Map();
  for (const m of rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) target.set(m[1], m[2]);

  for (const m of wb.matchAll(/<sheet [^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"[^>]*\/>/g)) {
    if (decode(m[1]) !== wanted) continue;
    const t = target.get(m[2]).replace(/^\/?(xl\/)?/, "");
    return files.get(`xl/${t}`);
  }
  throw new Error(`Sheet "${wanted}" not found`);
}

// ---------------------------------------------------------------- ADSO shape

const POS_LETTER = { R: "RB", W: "WR", Q: "QB", T: "TE", K: "K", D: "DEF" };

// Positional_VAL lays three position blocks side by side, and a block can hand
// off to another position partway down the page (QB -> TIGHT END -> DEFENSE).
// Rather than hard-code column offsets, anchor on the POS cell — "R12/1", i.e.
// overall position rank / rank within their own team — and read around it.
const POS_CELL = /^([A-Z])(\d+)\/(\d+)$/;

function parseRows(rows) {
  const out = [];
  for (const row of rows) {
    for (let c = 2; c < row.length; c++) {
      const m = POS_CELL.exec(row[c].trim());
      if (!m || !POS_LETTER[m[1]]) continue;

      const cell = (i) => (row[i] ?? "").trim();
      const name = cell(c - 2);
      if (!name) continue;

      const [team, bye] = cell(c - 1).split("/");
      const numOrNull = (s) => (s === "" || s === "NA" ? null : Number(s));

      out.push({
        name,
        position: POS_LETTER[m[1]],
        team: team || "FA",
        bye: bye ? Number(bye) : null,
        value: Number(cell(c + 1)),
        // VRK/ECR stay strings — they're round.pick ("2.05"), not decimals.
        vrk: cell(c + 2) === "NA" ? null : cell(c + 2) || null,
        ecr: cell(c + 3) || null,
        ps: numOrNull(cell(c + 4).replace("%", "")),
        posRank: Number(m[2]),
        teamPosRank: Number(m[3]),
        // Hidden helper columns: "RB12", then the standard-deviation tier.
        tier: Number(cell(c + 6)) || null,
      });
      c += 6; // skip past the block just consumed
    }
  }
  return out;
}

// Title line: "ADSO -- 10TM / 1QB (13) / 2RB (37) / ... / 2[RB/WR/TE]".
// The parenthesised number is the baseline rank where that position's VAL
// crosses zero — i.e. replacement level, straight from the source.
function parseLeague(title) {
  const teams = Number(/(\d+)TM/.exec(title)?.[1]) || null;
  const roster = {};
  const baseline = {};
  for (const m of title.matchAll(/(\d+)\s*(?:\[([A-Z/]+)\]|([A-Z/]+))\s*(?:\((\d+)\))?/g)) {
    const slot = (m[2] ?? m[3] ?? "").replace(/\//g, "_");
    if (!slot || slot === "TM") continue;
    roster[slot] = Number(m[1]);
    if (m[4]) baseline[slot] = Number(m[4]);
  }
  return { teams, roster, baseline };
}

// The `Form` sheet is the workbook's input panel: a column of numbers with the
// setting's name in the cell to its right. It is the only place bench size is
// recorded — the title line lists starters only — so read the roster from here
// and let the title supply the baselines.
const FORM_SLOTS = {
  QB: "QB",
  RB: "RB",
  WR: "WR",
  TE: "TE",
  K: "K",
  DST: "DST",
  BENCH: "BENCH",
  "QB/RB/WR/TE": "SUPERFLEX",
  "RB/WR/TE": "RB_WR_TE",
  "RB/WR": "RB_WR",
  "WR/TE": "WR_TE",
};

function parseForm(rows) {
  let teams = null;
  const roster = {};
  for (const row of rows) {
    for (let c = 1; c < row.length; c++) {
      const label = row[c].trim();
      const value = Number(row[c - 1]);
      if (!Number.isFinite(value) || row[c - 1].trim() === "") continue;
      if (label === "Teams") teams = value;
      else if (FORM_SLOTS[label]) roster[FORM_SLOTS[label]] = value;
    }
  }
  return { teams, roster };
}

function parseScoring(line) {
  const ppr = Number(/([\d.]+)\s*PPR\s*WR/i.exec(line)?.[1] ?? NaN);
  const format = Number.isNaN(ppr) ? null : ppr >= 1 ? "ppr" : ppr > 0 ? "half-ppr" : "standard";
  const date = /DATE:\s*([\d-]+)/.exec(line)?.[1] ?? null;
  return { format, ppr: Number.isNaN(ppr) ? null : ppr, date };
}

// ---------------------------------------------------------------- main

const inspo = join(ROOT, "inspo");
const arg = process.argv[2];
const file = arg
  ? join(ROOT, arg)
  : join(
      inspo,
      readdirSync(inspo)
        .filter((f) => /^ADSO-.*\.xlsx$/i.test(f))
        .sort()
        .pop(),
    );

const files = unzip(readFileSync(file));
const strings = sharedStrings(files.get("xl/sharedStrings.xml"));
const rows = sheetRows(openSheet(files, "Positional_VAL"), strings);

const findCell = (needle) =>
  rows.find((r) => r.some((c) => c.includes(needle)))?.find((c) => c.includes(needle)) ?? "";

const players = parseRows(rows);
if (players.length === 0) throw new Error("No players parsed — has the sheet layout changed?");

const league = parseLeague(findCell("ADSO"));
const scoring = parseScoring(findCell("DATE:"));

// The Form sheet is authoritative for roster construction (and is the only
// source for bench size); the title line keeps its baselines.
const form = parseForm(sheetRows(openSheet(files, "Form"), strings));
if (form.teams) league.teams = form.teams;
league.roster = { ...league.roster, ...form.roster };

const out = {
  source: basename(file),
  sheetDate: scoring.date,
  generatedAt: new Date().toISOString(),
  league,
  scoring: { format: scoring.format, ppr: scoring.ppr },
  players,
};

mkdirSync(join(ROOT, "src/data"), { recursive: true });
writeFileSync(join(ROOT, "src/data/adso.json"), `${JSON.stringify(out, null, 2)}\n`);

const byPos = {};
for (const p of players) byPos[p.position] = (byPos[p.position] ?? 0) + 1;
console.log(`${out.source} -> src/data/adso.json`);
console.log(`  ${players.length} players`, byPos);
console.log(`  league: ${league.teams} teams`, JSON.stringify(league.roster));
console.log(`  baseline (VAL=0 rank):`, JSON.stringify(league.baseline));
console.log(`  scoring: ${scoring.format} (${scoring.ppr} PPR), dated ${scoring.date}`);

// A points-per-reception value that isn't 0, 0.5 or 1 is almost always a
// decimal slip in the workbook's Form tab (0.05 typed for 0.5), and it silently
// reprices every WR and pass-catching RB on the sheet. Say so loudly — the fix
// is in the spreadsheet, not here, so a quiet extraction would ship bad values.
const COMMON_PPR = [0, 0.5, 1];
if (scoring.ppr !== null && !COMMON_PPR.includes(scoring.ppr)) {
  console.warn(
    `
  ⚠ Unusual scoring: ${scoring.ppr} points per reception.` +
      `
    Check "Receiving Receptions RB/WR/TE" on the workbook's Form tab` +
      `
    (0.05 is a common typo for 0.5). Every VAL on the sheet depends on it.`,
  );
}
