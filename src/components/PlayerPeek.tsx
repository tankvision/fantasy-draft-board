"use client";

import { useEffect, useMemo } from "react";
import { useDraft } from "@/lib/store";
import type { Player } from "@/lib/types";
import {
  INJURY_RISK_STYLES,
  INJURY_STYLES,
  POSITION_STYLES,
} from "@/lib/ui";
import { assignStarters, depthChartLabel } from "@/lib/roster";
import type { CoachChange } from "@/lib/teamContext";
import { STAFF_VERIFIED, badgesForPlayer } from "@/lib/teamSignals";
import PlayerAvatar from "@/components/PlayerAvatar";

function ppg(pts: number | undefined, games: number | undefined): string | undefined {
  if (pts === undefined || !games) return undefined;
  return (pts / games).toFixed(1);
}

// "2d ago" / "5h ago" / "just now" from a ms timestamp.
function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 0) return "just now";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

// Sleeper height is usually inches as a string ("72"); format to 6'0" when so.
function formatHeight(h: string | undefined): string | undefined {
  if (!h) return undefined;
  if (/^\d{2,3}$/.test(h)) {
    const inches = Number(h);
    return `${Math.floor(inches / 12)}'${inches % 12}"`;
  }
  return h;
}

// A player is "hurt" if Sleeper gave an injury status or a non-Active status.
function hasInjury(p: Player): boolean {
  return Boolean(
    p.injuryStatus ||
      (p.status && p.status.toLowerCase() !== "active") ||
      p.injuryBodyPart ||
      p.injuryNotes,
  );
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode | undefined | null;
}) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">
        {label}
      </span>
      <span className="text-sm font-medium tabular-nums text-zinc-800 dark:text-zinc-100">
        {value}
      </span>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-zinc-200 p-4 dark:border-zinc-800">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
        {title}
      </p>
      {children}
    </div>
  );
}

// "2026-09-07" -> "Sep 7". Parsed by hand: `new Date("2026-09-07")` is UTC
// midnight, which renders as the 6th for anyone west of Greenwich.
function shortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  const month = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ][Number(m) - 1];
  return month ? `${month} ${Number(d)}` : iso;
}

// One line of the coaching staff. `isNew` is the fantasy-relevant bit, so it
// gets the chip; continuity is stated plainly and left alone.
function Staff({
  role,
  coach,
  callsPlays,
}: {
  role: "HC" | "OC";
  coach: CoachChange | undefined;
  callsPlays: boolean;
}) {
  if (!coach) return null;
  return (
    <p className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-200">
      <span className="text-zinc-400">{role}</span>
      <span>{coach.name}</span>
      {coach.isNew && (
        <span className="rounded bg-violet-100 px-1 text-[10px] font-bold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
          NEW
        </span>
      )}
      {callsPlays && (
        <span className="text-xs text-zinc-400">· calls plays</span>
      )}
    </p>
  );
}

export default function PlayerPeek() {
  const { peekId, closePeek, players, playersById, picks, settings, teamSignals } =
    useDraft();

  const player = useMemo(
    () => (peekId ? playersById.get(peekId) ?? null : null),
    [peekId, playersById],
  );

  const depthLabel = useMemo(
    () => (player ? depthChartLabel(player, players) : undefined),
    [player, players],
  );

  // How many of my starters already share this player's bye week.
  const byeStack = useMemo(() => {
    if (!player?.bye) return 0;
    const byId = playersById;
    const mine = picks
      .filter((p) => p.teamIndex === settings.myTeamSlot - 1)
      .map((p) => byId.get(p.playerId))
      .filter((p): p is Player => Boolean(p));
    const { starters } = assignStarters(mine, settings.roster);
    return starters.filter((s) => s.player?.bye === player.bye).length;
  }, [player, players, playersById, picks, settings]);

  // Close on Escape while open.
  useEffect(() => {
    if (!player) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closePeek();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player, closePeek]);

  if (!player) return null;

  const style = POSITION_STYLES[player.position];
  const injury = player.injuryStatus ? INJURY_STYLES[player.injuryStatus] : null;
  const risk = player.injuryRisk ? INJURY_RISK_STYLES[player.injuryRisk] : null;
  const hasSheet =
    player.floor !== undefined ||
    player.avg !== undefined ||
    player.ceiling !== undefined ||
    player.sheetTier !== undefined ||
    player.sheetValue !== undefined ||
    player.ecr !== undefined ||
    player.sheetEcr !== undefined ||
    risk !== null;
  const height = formatHeight(player.height);
  // Reuses the board's scoping so the peek agrees with the badges: no team
  // context on a kicker or defense.
  const teamContext = badgesForPlayer(player, teamSignals).signal;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={closePeek}
    >
      <div
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-w-md sm:rounded-2xl dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start gap-3 p-4">
          <PlayerAvatar player={player} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-bold text-zinc-900 dark:text-zinc-50">
                {player.name}
              </h2>
              {player.rookie && (
                <span className="shrink-0 rounded bg-indigo-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  ROOKIE
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
              <span
                className={`rounded px-1.5 py-0.5 font-semibold ${style.badge}`}
              >
                {player.position}
                {player.posRank}
              </span>
              <span className="font-medium text-zinc-600 dark:text-zinc-300">
                {player.team}
                {player.jersey ? ` · #${player.jersey}` : ""}
              </span>
              {player.bye ? <span>Bye {player.bye}</span> : null}
            </div>
            {depthLabel && (
              <p className="mt-1 truncate text-xs text-zinc-500">
                📋 {depthLabel}
              </p>
            )}
          </div>
          <button
            onClick={closePeek}
            className="-mr-1 -mt-1 shrink-0 rounded-md p-2 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 active:scale-90 dark:hover:bg-zinc-800"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Injury — only when hurt */}
          {hasInjury(player) && (
            <div className="mx-4 mb-1 rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/40">
              <div className="flex items-center gap-2">
                {injury && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-bold ${injury.cls}`}
                  >
                    {injury.short}
                  </span>
                )}
                <span className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                  {player.status ?? player.injuryStatus ?? "Injury"}
                  {player.injuryBodyPart ? ` — ${player.injuryBodyPart}` : ""}
                </span>
              </div>
              {/* ESPN's reporter line is fresher and more specific than
                  Sleeper's note, so it leads when both are present. */}
              {(player.injuryComment ?? player.injuryNotes) && (
                <p className="mt-1.5 text-sm text-zinc-700 dark:text-zinc-200">
                  {player.injuryComment ?? player.injuryNotes}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-zinc-500">
                {player.injuryStartDate && (
                  <span>Since {player.injuryStartDate}</span>
                )}
                {player.newsUpdated && (
                  <span>Updated {relativeTime(player.newsUpdated)}</span>
                )}
              </div>
            </div>
          )}

          {/* Latest report for a player who is NOT flagged hurt. ESPN files
              these for healthy players too ("returned to full practice"),
              which is exactly the kind of thing you want mid-draft. */}
          {!hasInjury(player) && player.injuryComment && (
            <div className="mx-4 mb-1 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
              <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                Latest report
              </p>
              <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-200">
                {player.injuryComment}
              </p>
            </div>
          )}

          {/* Bye-stack heads-up */}
          {byeStack >= 2 && (
            <div className="mx-4 mb-1 mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              ⚠ Bye {player.bye} — you already start {byeStack} that week
            </div>
          )}

          {/* Draft market */}
          <Section title="Draft market">
            <div className="grid grid-cols-3 gap-3">
              <Stat label="ADP" value={player.adpFormatted} />
              <Stat
                label="Range"
                value={
                  player.high && player.low
                    ? `${player.low}–${player.high}`
                    : undefined
                }
              />
              <Stat
                label="Std dev"
                value={player.stdev ? player.stdev.toFixed(1) : undefined}
              />
              <Stat label="Overall" value={`#${player.overallRank}`} />
              <Stat
                label="Pos rank"
                value={`${player.position}${player.posRank}`}
              />
              <Stat
                label="VBD"
                value={player.value > 0 ? `+${player.value}` : player.value}
              />
              <Stat
                label="Times drafted"
                value={player.timesDrafted || undefined}
              />
            </div>
          </Section>

          {/* Production — last season actual + this season projection */}
          <Section title="Production">
            {player.lastPts !== undefined || player.projPts !== undefined ? (
              <div className="flex flex-col gap-3">
                {player.lastPts !== undefined && (
                  <div>
                    <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                      {settings.year - 1} actual
                    </p>
                    <div className="grid grid-cols-4 gap-3">
                      <Stat label="PPG" value={ppg(player.lastPts, player.lastGames)} />
                      <Stat label="Games" value={player.lastGames} />
                      <Stat label="Points" value={Math.round(player.lastPts)} />
                      <Stat
                        label="Snap %"
                        value={
                          player.snapShare !== undefined
                            ? `${Math.round(player.snapShare * 100)}%`
                            : undefined
                        }
                      />
                      <Stat
                        label="Finish"
                        value={
                          player.lastPosRank
                            ? `${player.position}${player.lastPosRank}`
                            : undefined
                        }
                      />
                    </div>
                  </div>
                )}
                {player.projPts !== undefined && (
                  <div>
                    <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                      {settings.year} projected
                    </p>
                    <div className="grid grid-cols-4 gap-3">
                      <Stat label="PPG" value={ppg(player.projPts, player.projGames)} />
                      <Stat label="Games" value={player.projGames} />
                      <Stat label="Points" value={Math.round(player.projPts)} />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-zinc-400">
                {player.rookie ? "No NFL history yet." : "No production data."}
              </p>
            )}
          </Section>

          {/* Team context — new staff, who calls plays, projected volume, and
              the QB situation. Hidden entirely when the league year doesn't
              match the curated snapshot (see teamSignals' season guard). */}
          {teamContext && (
            <Section title="Team context">
              <div className="flex flex-col gap-2 text-sm">
                {/* The whole staff, not just the new half. "No badge" used
                    to be ambiguous between a continuity staff and a team we
                    had no data on; naming the incumbent settles it. */}
                <Staff
                  role="HC"
                  coach={teamContext.headCoach}
                  callsPlays={teamContext.playCaller === "HC"}
                />
                <Staff
                  role="OC"
                  coach={teamContext.offCoord}
                  callsPlays={teamContext.playCaller === "OC"}
                />

                {teamContext.deltaPass !== undefined && (
                  <div className="grid grid-cols-2 gap-3">
                    <Stat
                      label="Pass rate"
                      value={
                        <>
                          {teamContext.pass2025}% → {teamContext.pass2026}%
                          <span
                            className={`ml-1 text-xs ${
                              teamContext.deltaPass < 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-sky-600 dark:text-sky-400"
                            }`}
                          >
                            {teamContext.deltaPass > 0 ? "+" : ""}
                            {teamContext.deltaPass}pp
                          </span>
                        </>
                      }
                    />
                    <Stat
                      label="Plays / game"
                      value={
                        teamContext.plays2026 !== undefined ? (
                          <>
                            {teamContext.plays2025} → {teamContext.plays2026}
                          </>
                        ) : undefined
                      }
                    />
                  </div>
                )}

                {teamContext.qbStarter && (
                  <p className="text-zinc-700 dark:text-zinc-200">
                    <span className="text-zinc-400">QB</span>{" "}
                    {teamContext.qbStarter.name}
                    {teamContext.qbStatus === "rookie" && (
                      <span className="ml-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        · rookie starter
                      </span>
                    )}
                    {teamContext.qbStatus === "new" && (
                      <span className="ml-1 text-xs font-medium text-violet-600 dark:text-violet-400">
                        · new starter
                      </span>
                    )}
                    {teamContext.qbStatus === "new" &&
                      teamContext.qbPrev &&
                      teamContext.qbPrev.length > 0 && (
                        <span className="block text-xs text-zinc-400">
                          {settings.year - 1}: {teamContext.qbPrev.join(", ")}
                        </span>
                      )}
                  </p>
                )}

                {/* Dating the snapshot beats telling the reader to go check:
                    they can see for themselves how old it is. */}
                <p className="text-[11px] text-zinc-400">
                  Staff verified {shortDate(STAFF_VERIFIED)}; pass-rate figures
                  are a preseason projection.
                </p>
              </div>
            </Section>
          )}

          {/* Your sheet — only when a cheat sheet supplied these */}
          {hasSheet && (
            <Section title="Your sheet">
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Floor" value={player.floor} />
                <Stat label="Avg" value={player.avg} />
                <Stat label="Ceiling" value={player.ceiling} />
                <Stat label="Tier" value={player.sheetTier} />
                <Stat label="VAL" value={player.sheetValue} />
                <Stat label="VRK" value={player.sheetVrk} />
                <Stat label="ECR" value={player.sheetEcr ?? player.ecr} />
                <Stat
                  label="Scarcity"
                  value={player.sheetPs === undefined ? undefined : `${player.sheetPs}%`}
                />
                {risk && (
                  <Stat
                    label="Injury risk"
                    value={<span className={risk.text}>{risk.label}</span>}
                  />
                )}
              </div>
            </Section>
          )}

          {/* Bio */}
          <Section title="Bio">
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Age" value={player.age} />
              <Stat label="Height" value={height} />
              <Stat
                label="Weight"
                value={player.weight ? `${player.weight} lb` : undefined}
              />
              <Stat
                label="Experience"
                value={
                  player.yearsExp === 0
                    ? "Rookie"
                    : player.yearsExp
                      ? `${player.yearsExp} yr`
                      : undefined
                }
              />
              <Stat label="College" value={player.college} />
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
