import type { Player, Position } from "@/lib/types";
import type { QbStarter } from "@/lib/sleeper";
import { normalizeName } from "@/lib/names";
import type { CoachChange } from "@/lib/teamContext";
import { STAFF_VERIFIED, TEAM_CONTEXT, TEAM_CONTEXT_SEASON } from "@/lib/teamContext";

// Team-level draft context, combining the curated snapshot in `teamContext`
// with what can be derived live from the player pool.
//
// Nothing here fetches: the current starting QB comes straight off Sleeper's
// depth chart, which every team already carries. That matters because it means
// the QB half of this self-corrects if a camp battle flips, while the coaching
// half — a static snapshot — cannot.

export type QbStatus = "rookie" | "new" | "returning" | "unknown";
export type VolumeLean = "run" | "pass" | "neutral";

// Percentage points of pass-rate change needed before we call it a real shift.
//
// Tuning note: 20 of the 21 changed teams project *downward* in pass rate
// (mean ≈ -4.2pp), which looks like regression toward a league baseline rather
// than 20 separate decisions to run more. A flat 5pp cut therefore surfaces
// only the genuine outliers — ARI (-11.4) and MIA (-8.5) lead — instead of
// badging two-thirds of the league. Raise it to quiet the board further.
const MATERIAL_PASS_SHIFT = 5;

// Positions a QB change actually moves the needle for. A new quarterback
// reshapes the passing game; it says little about a kicker or a defense.
const QB_SENSITIVE: Position[] = ["QB", "WR", "TE"];

// Positions that care about team volume at all.
const VOLUME_SENSITIVE: Position[] = ["QB", "RB", "WR", "TE"];

export interface TeamSignal {
  team: string;
  /** The staff, whether or not it changed. */
  headCoach?: CoachChange;
  offCoord?: CoachChange;
  /** The same people, but only when they are new — this is what badges read,
      so a continuity staff can be shown without being flagged as a change. */
  newHC?: CoachChange;
  newOC?: CoachChange;
  playCaller?: "HC" | "OC";
  /** Current starter, from the live depth chart (league-wide). */
  qbStarter?: QbStarter;
  qbStatus: QbStatus;
  /** Who threw for this team last season, for explaining a change. */
  qbPrev?: string[];
  /** Team pass rate, percent: last season and this season's projection. */
  pass2025?: number;
  pass2026?: number;
  /** Projected pass-rate change in percentage points (negative = more run). */
  deltaPass?: number;
  /** Offensive plays per game: last season and this season's projection. */
  plays2025?: number;
  plays2026?: number;
  /** Projected change in offensive plays per game. */
  deltaPlays?: number;
  lean: VolumeLean;
}

function leanFor(deltaPass: number | undefined): VolumeLean {
  if (deltaPass === undefined) return "neutral";
  if (deltaPass <= -MATERIAL_PASS_SHIFT) return "run";
  if (deltaPass >= MATERIAL_PASS_SHIFT) return "pass";
  return "neutral";
}

/**
 * Build per-team signals from the current player pool.
 *
 * Returns an empty map when `year` doesn't match the curated snapshot — the
 * coaching data can't age gracefully, so the feature goes silent rather than
 * quietly asserting last season's staff.
 */
export function buildTeamSignals(
  qbStarters: Record<string, QbStarter>,
  year: number,
): Map<string, TeamSignal> {
  const out = new Map<string, TeamSignal>();
  if (year !== TEAM_CONTEXT_SEASON) return out;

  const teams = new Set<string>([
    ...Object.keys(TEAM_CONTEXT),
    ...Object.keys(qbStarters),
  ]);

  for (const team of teams) {
    const ctx = TEAM_CONTEXT[team];
    const qbStarter = qbStarters[team];

    let qbStatus: QbStatus = "unknown";
    if (qbStarter) {
      const prev = ctx?.qb2025Passers;
      if (qbStarter.rookie) {
        qbStatus = "rookie";
      } else if (prev && prev.length > 0) {
        const seen = prev.map(normalizeName);
        qbStatus = seen.includes(normalizeName(qbStarter.name))
          ? "returning"
          : "new";
      }
    }

    const deltaPass =
      ctx?.pass2025 !== undefined && ctx?.pass2026 !== undefined
        ? Math.round((ctx.pass2026 - ctx.pass2025) * 10) / 10
        : undefined;
    const deltaPlays =
      ctx?.plays2025 !== undefined && ctx?.plays2026 !== undefined
        ? Math.round((ctx.plays2026 - ctx.plays2025) * 10) / 10
        : undefined;

    out.set(team, {
      team,
      headCoach: ctx?.headCoach,
      offCoord: ctx?.offCoord,
      newHC: ctx?.headCoach?.isNew ? ctx.headCoach : undefined,
      newOC: ctx?.offCoord?.isNew ? ctx.offCoord : undefined,
      playCaller: ctx?.playCaller,
      pass2025: ctx?.pass2025,
      pass2026: ctx?.pass2026,
      plays2025: ctx?.plays2025,
      plays2026: ctx?.plays2026,
      qbStarter,
      qbStatus,
      qbPrev: ctx?.qb2025Passers,
      deltaPass,
      deltaPlays,
      lean: leanFor(deltaPass),
    });
  }

  return out;
}

export interface PlayerBadges {
  signal: TeamSignal | null;
  /** Volume lean, only where the position cares about it. Never "neutral" —
      an immaterial shift is null, so callers can index the style map safely. */
  lean: Exclude<VolumeLean, "neutral"> | null;
  /** QB change, only for positions a QB change actually moves. */
  qbStatus: Exclude<QbStatus, "returning" | "unknown"> | null;
  /** True when the team changed HC or OC, whatever the volume projection says. */
  staffChange: boolean;
}

/**
 * Which badges a given player should show.
 *
 * Scoping is the whole point: team context attaches to a team but renders on a
 * player, so without limits a single change badges every skill player on that
 * roster and the board turns into wallpaper.
 */
export function badgesForPlayer(
  player: Player,
  signals: Map<string, TeamSignal>,
): PlayerBadges {
  const signal = signals.get(player.team?.toUpperCase() ?? "") ?? null;
  if (!signal || !VOLUME_SENSITIVE.includes(player.position)) {
    return { signal: null, lean: null, qbStatus: null, staffChange: false };
  }

  const qbStatus =
    QB_SENSITIVE.includes(player.position) &&
    (signal.qbStatus === "rookie" || signal.qbStatus === "new")
      ? signal.qbStatus
      : null;

  return {
    signal,
    lean: signal.lean === "neutral" ? null : signal.lean,
    qbStatus,
    staffChange: Boolean(signal.newHC || signal.newOC),
  };
}

// Re-exported so the UI can date the staff snapshot without reaching past this
// module into the curated file.
export { STAFF_VERIFIED };
