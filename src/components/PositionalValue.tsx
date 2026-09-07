"use client";

import { useCallback, useMemo } from "react";
import { useDraft } from "@/lib/store";
import { POSITIONS, type Player, type Position } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";
import { ADSO_BASELINE, ADSO_LEAGUE, adsoLabel } from "@/lib/adso";
import PlayerAvatar from "@/components/PlayerAvatar";

// A player is "on the sheet" when the cheat sheet supplied a value for them.
// This matters beyond display: sheet VAL (points over baseline, roughly -5..+11)
// and the app's ADP-derived VBD (a log ratio, which runs far higher for early
// picks) are different scales, so the two groups are never sorted together.
const onSheet = (p: Player) => p.sheetValue !== undefined;
const effValue = (p: Player) => p.sheetValue ?? p.value;
const effTier = (p: Player) => p.sheetTier ?? p.tier;

const POS_LABEL: Record<Position, string> = {
  QB: "QB",
  RB: "RB",
  WR: "WR",
  TE: "TE",
  K: "K",
  DEF: "DST",
};

function fmtVal(v: number): string {
  const r = Math.round(v * 10) / 10;
  return r > 0 ? `+${r}` : `${r}`;
}

// The sheet writes round.pick with the pick unpadded ("1.1" is round 1 pick 10,
// not pick 1), so the decimal half is read as two digits.
function pickNumber(rp: string | undefined, teams: number): number | null {
  if (!rp) return null;
  const [r, p = ""] = rp.split(".");
  const round = Number(r);
  const slot = Number(p.padEnd(2, "0"));
  if (!Number.isFinite(round) || !Number.isFinite(slot) || round < 1) return null;
  return (round - 1) * teams + slot;
}

function fmtPick(rp: string | undefined, teams: number): string | null {
  const n = pickNumber(rp, teams);
  if (n === null) return null;
  const round = Math.floor((n - 1) / teams) + 1;
  const slot = n - (round - 1) * teams;
  return `${round}.${String(slot).padStart(2, "0")}`;
}

interface Row {
  player: Player;
  posRank: number; // sheet's rank within position, falling back to list order
  vrk: string | null; // overall value rank as round.pick (K/DST have none)
  ecr: string | null; // consensus rank as round.pick
  edge: number | null; // picks the market lets them fall past their value
  ps: number | null; // positional scarcity, 0-100
  depth: number | null; // rank among their own team's players at the position
  tierBreak: boolean; // first player of a new tier
  cliff: number | null; // value drop to the previous player, when notable
  replacementAfter: boolean; // last player at or above replacement level
}

export default function PositionalValue() {
  const { players, draftedIds, picks, settings, queue, openPeek, sheet, updateSettings } =
    useDraft();

  const queued = useMemo(() => new Set(queue), [queue]);
  const myTeamIndex = settings.myTeamSlot - 1;

  // Round.pick figures on the sheet are numbered for the sheet's own league,
  // so they're read back with that team count rather than the user's.
  const sheetTeams = ADSO_LEAGUE.teams ?? settings.teams;

  // The bundled sheet's values are only meaningful for the league it was
  // exported for. Say so rather than letting the numbers quietly mislead.
  const mismatch = useMemo(() => {
    if (!sheet?.bundled) return null;
    const diffs: string[] = [];
    if (ADSO_LEAGUE.teams && settings.teams !== ADSO_LEAGUE.teams)
      diffs.push(`${ADSO_LEAGUE.teams}-team`);
    if (ADSO_LEAGUE.format && settings.format !== ADSO_LEAGUE.format)
      diffs.push(ADSO_LEAGUE.format === "half-ppr" ? "half-PPR" : ADSO_LEAGUE.format);
    if (settings.roster.FLEX !== ADSO_LEAGUE.roster.FLEX)
      diffs.push(`${ADSO_LEAGUE.roster.FLEX} FLEX`);
    return diffs.length ? diffs.join(" · ") : null;
  }, [sheet, settings]);

  // Adopt the bundled sheet's league wholesale. Only settings change — the
  // in-progress draft, queue and profile all survive.
  const matchSheetSettings = useCallback(() => {
    updateSettings({
      ...(ADSO_LEAGUE.teams ? { teams: ADSO_LEAGUE.teams } : {}),
      ...(ADSO_LEAGUE.format ? { format: ADSO_LEAGUE.format } : {}),
      roster: { ...ADSO_LEAGUE.roster },
    });
  }, [updateSettings]);

  // Player id -> 0-based team that drafted them (for the strike-out styling).
  const drafterOf = useMemo(() => {
    const m = new Map<string, number>();
    for (const pk of picks) m.set(pk.playerId, pk.teamIndex);
    return m;
  }, [picks]);

  // One column per position. Sheet players sort by VAL and carry the sheet's
  // own ranks; anyone the sheet doesn't cover is held back separately.
  const columns = useMemo(() => {
    const byPos = new Map<Position, Player[]>();
    for (const p of players) {
      const list = byPos.get(p.position) ?? [];
      list.push(p);
      byPos.set(p.position, list);
    }

    return POSITIONS.map((pos) => {
      const all = byPos.get(pos) ?? [];
      const sorted = all
        .filter(onSheet)
        .sort((a, b) => effValue(b) - effValue(a));
      // Not on the sheet: keep ADP order, never interleaved with the above.
      const offSheet = all.filter((p) => !onSheet(p)).sort((a, b) => a.adp - b.adp);

      // Replacement level is where VAL crosses zero — the sheet's baseline is
      // that rank by construction, so this needs no roster math of its own.
      let lastAbove = -1;
      sorted.forEach((p, i) => {
        if (effValue(p) >= 0) lastAbove = i;
      });

      const rows: Row[] = sorted.map((player, i) => {
        const prev = sorted[i - 1];
        const drop = prev ? effValue(prev) - effValue(player) : 0;
        const vrkPick = pickNumber(player.sheetVrk, sheetTeams);
        const ecrPick = pickNumber(player.sheetEcr, sheetTeams);
        return {
          player,
          posRank: player.sheetPosRank ?? i + 1,
          vrk: fmtPick(player.sheetVrk, sheetTeams),
          ecr: fmtPick(player.sheetEcr, sheetTeams),
          edge: vrkPick !== null && ecrPick !== null ? ecrPick - vrkPick : null,
          ps: player.sheetPs ?? null,
          depth: player.sheetTeamPosRank ?? null,
          tierBreak: Boolean(prev) && effTier(prev) !== effTier(player),
          cliff: drop >= 1.5 ? drop : null,
          replacementAfter: i === lastAbove,
        };
      });

      const startableLeft = sorted.filter(
        (p) => effValue(p) > 0 && !draftedIds.has(p.id),
      ).length;
      return { pos, rows, offSheet, startableLeft, baseline: ADSO_BASELINE[pos] };
    });
  }, [players, draftedIds, sheetTeams]);

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 p-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Positional Value
          <span className="ml-2 text-xs font-normal text-zinc-400">
            {sheet?.bundled ? `ADSO · ${adsoLabel()}` : (sheet?.fileName ?? "by value rank")}
          </span>
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
          <Key label="VAL">points over replacement</Key>
          <Key label="VRK">value rank</Key>
          <Key label="ECR">consensus rank</Key>
          <Key label="PS">positional scarcity</Key>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-3 border-b border-dashed border-amber-500" />
            replacement line
          </span>
        </div>
      </div>

      {mismatch && (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
          <span>
            Sheet values are computed for a {mismatch} league — your settings
            differ, so VAL and the replacement line are approximate. Re-export
            the sheet at your settings for exact numbers.
          </span>
          {/* Settings persist per league profile, so a newly bundled sheet
              can't reach a draft saved under the previous one. Offer the
              one-click alignment rather than making it a manual re-entry. */}
          <button
            type="button"
            onClick={matchSheetSettings}
            className="rounded border border-amber-400 px-1.5 py-0.5 font-medium hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900/40"
          >
            Match sheet
          </button>
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-x-auto p-2">
        <div className="flex h-full gap-2">
          {columns.map(({ pos, rows, offSheet, startableLeft, baseline }) => {
            const style = POSITION_STYLES[pos];
            const scarce = pos !== "K" && pos !== "DEF";
            return (
              <div
                key={pos}
                className="flex min-h-0 w-[236px] shrink-0 flex-col rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between gap-1 border-b border-zinc-200 px-2 py-1.5 dark:border-zinc-800">
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-bold ${style.badge}`}
                  >
                    {POS_LABEL[pos]}
                  </span>
                  {scarce && (
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        startableLeft <= 3
                          ? "text-rose-600 dark:text-rose-400"
                          : startableLeft <= 6
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-zinc-400"
                      }`}
                      title="Players above replacement level still available"
                    >
                      {startableLeft} left
                    </span>
                  )}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {rows.map((row) => (
                    <PlayerRow
                      key={row.player.id}
                      row={row}
                      baseline={baseline}
                      drafterTeam={drafterOf.get(row.player.id)}
                      isMine={drafterOf.get(row.player.id) === myTeamIndex}
                      isQueued={queued.has(row.player.id)}
                      onPeek={openPeek}
                    />
                  ))}

                  {offSheet.length > 0 && (
                    <>
                      <div
                        className="flex items-center gap-1.5 px-2 pb-0.5 pt-2"
                        title="These players aren't on the cheat sheet, so they have no VAL. They're ordered by ADP and can't be value-compared to the list above."
                      >
                        <span className="text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
                          Not on sheet
                        </span>
                        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
                      </div>
                      {offSheet.map((player) => (
                        <OffSheetRow
                          key={player.id}
                          player={player}
                          drafterTeam={drafterOf.get(player.id)}
                          isMine={drafterOf.get(player.id) === myTeamIndex}
                          isQueued={queued.has(player.id)}
                          onPeek={openPeek}
                        />
                      ))}
                    </>
                  )}

                  {rows.length === 0 && offSheet.length === 0 && (
                    <p className="p-3 text-center text-xs text-zinc-400">
                      No players.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Key({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span>
      <span className="font-semibold text-zinc-500 dark:text-zinc-300">
        {label}
      </span>{" "}
      {children}
    </span>
  );
}

function PlayerRow({
  row,
  baseline,
  drafterTeam,
  isMine,
  isQueued,
  onPeek,
}: {
  row: Row;
  baseline: number | undefined;
  drafterTeam: number | undefined;
  isMine: boolean;
  isQueued: boolean;
  onPeek: (id: string) => void;
}) {
  const { player, posRank, vrk, ecr, edge, ps, depth, tierBreak, cliff } = row;
  const drafted = drafterTeam !== undefined;
  const val = effValue(player);
  const shade =
    effTier(player) % 2 === 0
      ? "bg-zinc-50 dark:bg-zinc-800/40"
      : "bg-transparent";

  return (
    <>
      {tierBreak && (
        <div className="flex items-center gap-1.5 bg-white px-2 pb-0.5 pt-1.5 dark:bg-zinc-900">
          <span className="text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
            Tier {effTier(player)}
          </span>
          <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
          {cliff !== null && (
            <span
              className="text-[9px] font-bold text-rose-500"
              title={`Value drops ${cliff.toFixed(1)} from the tier above`}
            >
              ▼{cliff.toFixed(1)}
            </span>
          )}
        </div>
      )}
      <button
        onClick={() => onPeek(player.id)}
        title={`${player.name} — VAL ${fmtVal(val)}${
          vrk ? `, value rank ${vrk}` : ""
        }${ecr ? `, consensus ${ecr}` : ""}${
          ps !== null ? `, ${ps}% positional scarcity` : ""
        }${player.adpFormatted ? `, ADP ${player.adpFormatted}` : ""}`}
        className={`flex w-full items-center gap-1.5 border-l-2 px-2 py-1 text-left transition active:scale-[0.99] ${shade} ${
          isMine
            ? "border-l-emerald-500"
            : drafted
              ? "border-l-transparent opacity-45"
              : "border-l-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
        }`}
      >
        <span className="w-5 shrink-0 text-center text-[11px] font-medium tabular-nums text-zinc-400">
          {posRank}
        </span>
        <PlayerAvatar player={player} size={20} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="flex items-center gap-1">
            <span
              className={`truncate text-xs font-medium text-zinc-900 dark:text-zinc-100 ${
                drafted ? "line-through" : ""
              }`}
            >
              {player.name}
            </span>
            {/* Second or third on their own team at this position. */}
            {depth !== null && depth > 1 && (
              <span
                className="shrink-0 rounded bg-zinc-200 px-1 text-[9px] font-semibold leading-tight text-zinc-500 dark:bg-zinc-700 dark:text-zinc-400"
                title={`No. ${depth} at the position on their own team`}
              >
                {depth}
              </span>
            )}
            {isQueued && !drafted && (
              <span className="shrink-0 text-[10px] text-amber-400">★</span>
            )}
          </span>
          <span className="flex items-center gap-1 truncate text-[10px] text-zinc-400">
            <span className="truncate">
              {player.team}
              {player.bye ? ` · B${player.bye}` : ""}
              {vrk ? ` · ${vrk}` : ""}
            </span>
            {/* How far past their value the market lets them fall. */}
            {edge !== null && Math.abs(edge) >= 5 && (
              <span
                className={`shrink-0 font-semibold tabular-nums ${
                  edge > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-500"
                }`}
                title={
                  edge > 0
                    ? `Consensus has them ${edge} picks later than their value — you can wait`
                    : `Consensus has them ${-edge} picks earlier than their value — you'd have to reach`
                }
              >
                {edge > 0 ? `+${edge}` : edge}
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span
            className={`block text-xs font-semibold tabular-nums ${
              val > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-zinc-400"
            }`}
          >
            {fmtVal(val)}
          </span>
          <span className="block text-[10px] tabular-nums text-zinc-400">
            {ps !== null ? `${ps}%` : player.adpFormatted}
          </span>
        </span>
      </button>
      {row.replacementAfter && (
        <div
          className="mx-2 my-0.5 flex items-center gap-1"
          title={
            baseline
              ? `Replacement level — the sheet's baseline is the No. ${baseline} player at this position. VAL goes negative below here.`
              : "Replacement level — VAL goes negative below here"
          }
        >
          <span className="h-px flex-1 border-b border-dashed border-amber-400/70" />
          <span className="text-[8px] font-semibold uppercase tracking-wide text-amber-500">
            repl{baseline ? ` ${baseline}` : ""}
          </span>
          <span className="h-px flex-1 border-b border-dashed border-amber-400/70" />
        </div>
      )}
    </>
  );
}

// A player the cheat sheet doesn't cover. Shown without a VAL, because the
// app's derived value isn't on the same scale as the sheet's.
function OffSheetRow({
  player,
  drafterTeam,
  isMine,
  isQueued,
  onPeek,
}: {
  player: Player;
  drafterTeam: number | undefined;
  isMine: boolean;
  isQueued: boolean;
  onPeek: (id: string) => void;
}) {
  const drafted = drafterTeam !== undefined;
  return (
    <button
      onClick={() => onPeek(player.id)}
      title={`${player.name} — not on the cheat sheet; ADP ${player.adpFormatted}`}
      className={`flex w-full items-center gap-1.5 border-l-2 px-2 py-1 text-left transition active:scale-[0.99] ${
        isMine
          ? "border-l-emerald-500"
          : drafted
            ? "border-l-transparent opacity-45"
            : "border-l-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
      }`}
    >
      <span className="w-5 shrink-0 text-center text-[11px] text-zinc-300 dark:text-zinc-600">
        –
      </span>
      <PlayerAvatar player={player} size={20} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="flex items-center gap-1">
          <span
            className={`truncate text-xs font-medium text-zinc-500 dark:text-zinc-400 ${
              drafted ? "line-through" : ""
            }`}
          >
            {player.name}
          </span>
          {isQueued && !drafted && (
            <span className="shrink-0 text-[10px] text-amber-400">★</span>
          )}
        </span>
        <span className="block truncate text-[10px] text-zinc-400">
          {player.team}
          {player.bye ? ` · B${player.bye}` : ""}
        </span>
      </span>
      <span className="shrink-0 text-right text-[10px] tabular-nums text-zinc-400">
        {player.adpFormatted}
      </span>
    </button>
  );
}
