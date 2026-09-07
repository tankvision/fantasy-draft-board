"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useDraft } from "@/lib/store";
import { POSITIONS, type Player, type Position } from "@/lib/types";
import {
  INJURY_RISK_STYLES,
  INJURY_STYLES,
  POSITION_STYLES,
  TEAM_SIGNAL_STYLES,
  shadeFraction,
} from "@/lib/ui";
import { nextPickForTeam } from "@/lib/snake";
import { survivalProbability } from "@/lib/projection";
import { byeRiskMap, handcuffTargets, type ByeRisk } from "@/lib/roster";
import type { PlayerBadges } from "@/lib/teamSignals";
import { badgesForPlayer } from "@/lib/teamSignals";
import PlayerAvatar from "@/components/PlayerAvatar";

type Filter = "ALL" | Position;
type Sort = "adp" | "value";

const FILTERS: Filter[] = ["ALL", ...POSITIONS];

// Effective value/tier prefer imported-sheet data, falling back to derived.
const effValue = (p: Player) => p.sheetValue ?? p.value;
const effTier = (p: Player) => p.sheetTier ?? p.tier;

interface ProjRanges {
  floor: [number, number];
  avg: [number, number];
  ceiling: [number, number];
}

function ProjCell({
  value,
  range,
}: {
  value: number | undefined;
  range: [number, number];
}) {
  if (value === undefined)
    return <span className="w-9 text-center text-zinc-300">–</span>;
  const frac = shadeFraction(value, range[0], range[1]);
  return (
    <span
      className="w-9 rounded text-center tabular-nums text-zinc-700 dark:text-zinc-200"
      style={{ backgroundColor: `rgba(56,189,248,${frac * 0.55})` }}
    >
      {Math.round(value)}
    </span>
  );
}

// Explains a volume badge: the projected shift plus whoever drives it.
function teamSignalTitle(badges: PlayerBadges): string | undefined {
  const sig = badges.signal;
  if (!sig) return undefined;
  const bits: string[] = [];
  if (sig.deltaPass !== undefined && sig.pass2025 !== undefined) {
    bits.push(
      `Pass rate ${sig.pass2025}% → ${sig.pass2026}% (${sig.deltaPass > 0 ? "+" : ""}${sig.deltaPass}pp)`,
    );
  }
  if (sig.deltaPlays !== undefined) {
    bits.push(
      `${sig.deltaPlays > 0 ? "+" : ""}${sig.deltaPlays} plays/game projected`,
    );
  }
  if (sig.newHC) bits.push(`New HC ${sig.newHC.name}`);
  if (sig.newOC) bits.push(`New OC ${sig.newOC.name}`);
  if (sig.playCaller) bits.push(`${sig.playCaller} calls plays`);
  return bits.join(" · ") || undefined;
}

function PlayerCard({
  player,
  selected,
  queued,
  survival,
  valueRank,
  showProj,
  projRanges,
  isHandcuff,
  byeRisk,
  badges,
  onDraft,
  onQueue,
  onPeek,
}: {
  player: Player;
  selected: boolean;
  queued: boolean;
  survival: number | null;
  valueRank: number;
  showProj: boolean;
  projRanges: ProjRanges;
  isHandcuff: boolean;
  byeRisk: ByeRisk | undefined;
  badges: PlayerBadges;
  onDraft: (id: string) => void;
  onQueue: (id: string) => void;
  onPeek: (id: string) => void;
}) {
  const style = POSITION_STYLES[player.position];
  const injury = player.injuryStatus ? INJURY_STYLES[player.injuryStatus] : null;
  const risk = player.injuryRisk ? INJURY_RISK_STYLES[player.injuryRisk] : null;

  // Sleeper vs reach: value rank better (lower) than ADP rank = sleeper.
  const delta = player.overallRank - valueRank;

  let survivalEdge = "";
  if (survival !== null) {
    if (survival < 0.25) survivalEdge = "ring-1 ring-rose-400/60";
    else if (survival > 0.6) survivalEdge = "ring-1 ring-sky-400/50";
  }

  return (
    <div
      id={`player-${player.id}`}
      className={`group flex items-center gap-2 border-l-4 ${style.accent} rounded-r-md bg-white pr-2 shadow-sm transition hover:shadow dark:bg-zinc-900 ${
        selected ? "ring-2 ring-zinc-900 dark:ring-white" : survivalEdge
      }`}
    >
      <button
        onClick={() => onDraft(player.id)}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-r-md px-2 py-2 text-left transition active:bg-zinc-50 dark:active:bg-zinc-800/50"
        title="Draft to the team on the clock"
      >
        <span className="w-6 shrink-0 text-center text-xs font-medium tabular-nums text-zinc-400">
          {player.overallRank}
        </span>
        <PlayerAvatar player={player} size={30} />
        <span
          className={`w-11 shrink-0 rounded px-1.5 py-0.5 text-center text-xs font-semibold ${style.badge}`}
        >
          {player.position}
          {player.posRank}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
              {player.name}
            </span>
            {player.rookie && (
              <span
                className="shrink-0 rounded bg-indigo-500 px-1 text-[10px] font-bold text-white"
                title="Rookie"
              >
                R
              </span>
            )}
            {injury && (
              <span
                className={`shrink-0 rounded px-1 text-[10px] font-bold ${injury.cls}`}
                title={player.injuryStatus}
              >
                {injury.short}
              </span>
            )}
            {risk && (
              <span
                className={`inline-flex h-2 w-2 shrink-0 rounded-full ${risk.dot}`}
                title={`Injury risk: ${risk.label}`}
              />
            )}
            {isHandcuff && (
              <span
                className="shrink-0 rounded bg-teal-100 px-1 text-[10px] font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                title="Handcuff to one of your RBs"
              >
                🔗
              </span>
            )}
          </span>
          <span className="flex items-center gap-1 truncate text-xs text-zinc-500">
            <span className="truncate">
              {player.team}
              {player.bye ? ` · Bye ${player.bye}` : ""} · Tier {effTier(player)}
            </span>
            {/* Sits beside the bye it refers to, not up on the name line: this
                is a caveat on the bye week, not an attribute of the player. */}
            {byeRisk && (
              <span
                className={`shrink-0 rounded px-1 text-[9px] font-bold ${
                  byeRisk.severity === "high"
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                }`}
                title={`Drafting him puts ${byeRisk.count} of your starters on the Week ${byeRisk.week} bye`}
              >
                ⚠ {byeRisk.count} on bye
              </span>
            )}
            {/* Team context sits here rather than on the name line, which
                already carries rookie / injury / risk / handcuff badges. */}
            {badges.lean && (
              <span
                className={`shrink-0 rounded px-1 text-[9px] font-bold ${TEAM_SIGNAL_STYLES[badges.lean].cls}`}
                title={teamSignalTitle(badges)}
              >
                {TEAM_SIGNAL_STYLES[badges.lean].label}
              </span>
            )}
            {badges.qbStatus && (
              <span
                className={`shrink-0 rounded px-1 text-[9px] font-bold ${
                  badges.qbStatus === "rookie"
                    ? TEAM_SIGNAL_STYLES.rookieQb.cls
                    : TEAM_SIGNAL_STYLES.newQb.cls
                }`}
                title={
                  badges.signal?.qbStarter
                    ? `${badges.qbStatus === "rookie" ? "Rookie" : "New"} starting QB: ${badges.signal.qbStarter.name}`
                    : undefined
                }
              >
                {badges.qbStatus === "rookie"
                  ? TEAM_SIGNAL_STYLES.rookieQb.label
                  : TEAM_SIGNAL_STYLES.newQb.label}
              </span>
            )}
          </span>
        </span>

        {showProj && (
          <span className="hidden shrink-0 items-center gap-0.5 text-xs md:flex">
            <ProjCell value={player.floor} range={projRanges.floor} />
            <ProjCell value={player.avg} range={projRanges.avg} />
            <ProjCell value={player.ceiling} range={projRanges.ceiling} />
          </span>
        )}

        {/* Sleeper / reach arrow */}
        <span className="w-8 shrink-0 text-center text-xs font-semibold tabular-nums">
          {Math.abs(delta) >= 5 ? (
            delta > 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400">
                ▲{delta}
              </span>
            ) : (
              <span className="text-rose-500">▼{Math.abs(delta)}</span>
            )
          ) : (
            <span className="text-zinc-300 dark:text-zinc-600">–</span>
          )}
        </span>

        <span className="shrink-0 text-right">
          <span className="block text-sm font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
            {player.adpFormatted}
          </span>
          <span
            className={`block text-xs font-medium tabular-nums ${
              effValue(player) > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-zinc-400"
            }`}
          >
            {effValue(player) > 0 ? `+${effValue(player)}` : effValue(player)}{" "}
            {player.sheetValue !== undefined ? "val" : "VBD"}
          </span>
        </span>
        {survival !== null && (
          <span
            className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums text-zinc-400"
            title="Chance still available at your next pick"
          >
            {Math.round(survival * 100)}%
          </span>
        )}
      </button>
      <button
        onClick={() => onPeek(player.id)}
        className="shrink-0 rounded p-2 text-base leading-none text-zinc-300 transition hover:text-sky-500 active:scale-90 active:text-sky-500 dark:text-zinc-600"
        title="Player details"
        aria-label={`Details for ${player.name}`}
      >
        ⓘ
      </button>
      <button
        onClick={() => onQueue(player.id)}
        className={`shrink-0 rounded p-2 text-lg leading-none transition active:scale-90 ${
          queued
            ? "text-amber-400"
            : "text-zinc-300 hover:text-amber-400 active:text-amber-400 dark:text-zinc-600"
        }`}
        title={queued ? "Remove from queue" : "Add to queue (q)"}
      >
        {queued ? "★" : "☆"}
      </button>
    </div>
  );
}

export default function BigBoard() {
  const {
    players,
    playersById,
    queue,
    draftedIds,
    currentPick,
    onClockTeam,
    settings,
    sheet,
    picks,
    draftPlayer,
    toggleQueue,
    openPeek,
    undo,
    loading,
    error,
    teamSignals,
  } = useDraft();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [sort, setSort] = useState<Sort>("adp");
  const [showProj, setShowProj] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const queuedSet = useMemo(() => new Set(queue), [queue]);

  // Available backups to my rostered RBs — flagged with a 🔗 on the board.
  const hcTargets = useMemo(() => {
    const myTeamIndex = settings.myTeamSlot - 1;
    const byId = playersById;
    const mine = picks
      .filter((p) => p.teamIndex === myTeamIndex)
      .map((p) => byId.get(p.playerId))
      .filter((p): p is Player => Boolean(p));
    return handcuffTargets(mine, players, draftedIds);
  }, [players, playersById, picks, settings.myTeamSlot, draftedIds]);

  // Bye-week clustering: what each available player would do to my starters'
  // bye distribution. One pass for the board, same thresholds My Team uses.
  const byeRisks = useMemo(() => {
    const myTeamIndex = settings.myTeamSlot - 1;
    const mine = picks
      .filter((p) => p.teamIndex === myTeamIndex)
      .map((p) => playersById.get(p.playerId))
      .filter((p): p is Player => Boolean(p));
    return byeRiskMap(mine, players, settings.roster);
  }, [players, playersById, picks, settings.myTeamSlot, settings.roster]);
  const hasProj = useMemo(
    () => players.some((p) => p.avg !== undefined),
    [players],
  );

  // Rank all players by effective value (for the sleeper/reach delta).
  const valueRankMap = useMemo(() => {
    const ranked = [...players].sort((a, b) => effValue(b) - effValue(a));
    const m = new Map<string, number>();
    ranked.forEach((p, i) => m.set(p.id, i + 1));
    return m;
  }, [players]);

  // Heatmap ranges for the projection columns.
  const projRanges = useMemo<ProjRanges>(() => {
    const range = (key: "floor" | "avg" | "ceiling"): [number, number] => {
      const vals = players
        .map((p) => p[key])
        .filter((v): v is number => v !== undefined);
      return vals.length ? [Math.min(...vals), Math.max(...vals)] : [0, 1];
    };
    return { floor: range("floor"), avg: range("avg"), ceiling: range("ceiling") };
  }, [players]);

  // "No players match." used to be the answer to three different questions —
  // he doesn't exist, he's filtered out, or he's already drafted — and during
  // a live draft those need very different reactions. Count the last two so
  // the list can say which one it is.
  const { available, hiddenByFilter, hiddenAsDrafted } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchesQuery = (p: Player) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.team.toLowerCase().includes(q);

    const list: Player[] = [];
    let byFilter = 0;
    let asDrafted = 0;
    for (const p of players) {
      if (!matchesQuery(p)) continue;
      if (draftedIds.has(p.id)) {
        asDrafted += 1;
        continue;
      }
      if (filter !== "ALL" && p.position !== filter) {
        byFilter += 1;
        continue;
      }
      list.push(p);
    }
    if (sort === "value") list.sort((a, b) => effValue(b) - effValue(a));
    return {
      available: list,
      hiddenByFilter: q ? byFilter : 0,
      hiddenAsDrafted: q ? asDrafted : 0,
    };
  }, [players, draftedIds, filter, query, sort]);

  const isMyPick = onClockTeam === settings.myTeamSlot - 1;
  const myNextPick = nextPickForTeam(
    settings.myTeamSlot - 1,
    settings.teams,
    currentPick + 1,
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing =
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT");

      if (typing) {
        if (e.key === "Escape") (el as HTMLElement).blur();
        // Only the search box hands off to the board on ArrowDown. Applying
        // this to every input hijacked the arrow keys that number fields need
        // to increment/decrement, which made the settings inputs feel frozen:
        // pressing Down blurred the field instead of changing its value.
        if (e.key === "ArrowDown" && el === searchRef.current) {
          e.preventDefault();
          (el as HTMLElement).blur();
          if (available[0]) setSelectedId(available[0].id);
        }
        return;
      }

      if (e.key === "u") {
        e.preventDefault();
        undo();
        return;
      }

      const idx = available.findIndex((p) => p.id === selectedId);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next =
          available[Math.min(idx + 1, available.length - 1)] ?? available[0];
        if (next) setSelectedId(next.id);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = available[Math.max(idx - 1, 0)] ?? available[0];
        if (prev) setSelectedId(prev.id);
      } else if (e.key === "Enter" && selectedId) {
        e.preventDefault();
        if (available.some((p) => p.id === selectedId)) draftPlayer(selectedId);
      } else if (e.key === "q" && selectedId) {
        e.preventDefault();
        toggleQueue(selectedId);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [available, selectedId, draftPlayer, toggleQueue, undo]);

  useEffect(() => {
    if (selectedId) {
      document
        .getElementById(`player-${selectedId}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId]);

  const singlePosition = filter !== "ALL";

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-col gap-2 border-b border-zinc-200 p-3 dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            Best Available
            <span className="ml-2 text-xs font-normal text-zinc-400">
              {available.length} players
            </span>
            {sheet && (
              <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                sheet loaded
              </span>
            )}
          </h2>
          <div className="flex items-center gap-2">
            {hasProj && (
              <button
                onClick={() => setShowProj((v) => !v)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition active:scale-95 ${showProj ? "border-sky-400 bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300" : "border-zinc-300 text-zinc-500 dark:border-zinc-700"}`}
                title="Show Floor / Avg / Ceiling projections"
              >
                Proj
              </button>
            )}
            <div className="flex overflow-hidden rounded-md border border-zinc-300 text-xs dark:border-zinc-700">
              <button
                onClick={() => setSort("adp")}
                className={`px-3 py-1.5 font-medium transition ${sort === "adp" ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "text-zinc-500 active:bg-zinc-100 dark:active:bg-zinc-800"}`}
              >
                ADP
              </button>
              <button
                onClick={() => setSort("value")}
                className={`px-3 py-1.5 font-medium transition ${sort === "value" ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "text-zinc-500 active:bg-zinc-100 dark:active:bg-zinc-800"}`}
              >
                Value
              </button>
            </div>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search  ( / )"
              className="w-36 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                filter === f
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 active:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loading && (
          <p className="p-4 text-center text-sm text-zinc-500">
            Loading current ADP…
          </p>
        )}
        {error && (
          <p className="p-4 text-center text-sm text-rose-500">
            {error} — check your connection and try Reload in Settings.
          </p>
        )}
        {!loading &&
          !error &&
          (hiddenByFilter > 0 || hiddenAsDrafted > 0) && (
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              {hiddenByFilter > 0 && (
                <span>
                  {hiddenByFilter} more match
                  {hiddenByFilter === 1 ? "es" : ""} outside the {filter} filter
                  <button
                    onClick={() => setFilter("ALL")}
                    className="ml-1.5 rounded bg-amber-200 px-1.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-900 dark:text-amber-100"
                  >
                    Show all
                  </button>
                </span>
              )}
              {hiddenAsDrafted > 0 && (
                <span>
                  {hiddenAsDrafted} already drafted — press{" "}
                  <kbd className="rounded bg-amber-200 px-1 font-semibold dark:bg-amber-900">
                    /
                  </kbd>{" "}
                  to find them
                </span>
              )}
            </div>
          )}
        {!loading && !error && available.length === 0 && (
          <p className="p-4 text-center text-sm text-zinc-500">
            No available players match.
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          {available.map((p, i) => {
            const prev = available[i - 1];
            // Tier separators in single-position view (that's how cheat sheets
            // lay out tiers — one column per position).
            const showDivider =
              singlePosition && prev && effTier(prev) !== effTier(p);
            return (
              <div key={p.id}>
                {showDivider && (
                  <div className="flex items-center gap-2 px-2 pb-1 pt-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                      Tier {effTier(p)}
                    </span>
                    <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                  </div>
                )}
                <PlayerCard
                  player={p}
                  selected={p.id === selectedId}
                  queued={queuedSet.has(p.id)}
                  survival={isMyPick ? survivalProbability(p, myNextPick) : null}
                  valueRank={valueRankMap.get(p.id) ?? p.overallRank}
                  showProj={showProj}
                  projRanges={projRanges}
                  isHandcuff={hcTargets.has(p.id)}
                  byeRisk={byeRisks.get(p.id)}
                  badges={badgesForPlayer(p, teamSignals)}
                  onDraft={draftPlayer}
                  onQueue={toggleQueue}
                  onPeek={openPeek}
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
