// Pick repair: editing the middle of a draft record.
//
// Undo can only pop the tail, which is useless when the mistake is fifteen
// picks back and everything behind it is correct. These operations edit in
// place instead, and are pure so the UI can show the user exactly what an edit
// will do before committing it — the preview and the commit run the same code.

import type { DraftPick } from "@/lib/types";
import { teamOnClock } from "@/lib/snake";

export type PickEdit =
  | { kind: "replace"; pickNumber: number; playerId: string }
  | { kind: "insert"; pickNumber: number; playerId: string }
  | { kind: "remove"; pickNumber: number };

// A pick's number and owning team are pure functions of its position in the
// list, so every edit is a splice followed by a renumber.
export function renumber(picks: DraftPick[], teams: number): DraftPick[] {
  return picks.map((p, i) => ({
    playerId: p.playerId,
    pickNumber: i + 1,
    teamIndex: teamOnClock(i + 1, teams),
  }));
}

// The picks list this edit would produce, or null if it isn't legal (out of
// range, or it would put the same player in the draft twice).
export function applyEdit(
  picks: DraftPick[],
  edit: PickEdit,
  teams: number,
): DraftPick[] | null {
  const i = edit.pickNumber - 1;

  if (edit.kind === "insert") {
    if (picks.some((p) => p.playerId === edit.playerId)) return null;
    if (i < 0 || i > picks.length) return null;
    const next = [...picks];
    next.splice(i, 0, { playerId: edit.playerId, pickNumber: i + 1, teamIndex: 0 });
    return renumber(next, teams);
  }

  if (i < 0 || i >= picks.length) return null;

  if (edit.kind === "remove") {
    const next = [...picks];
    next.splice(i, 1);
    return renumber(next, teams);
  }

  // replace — the slot doesn't move, so no renumber is needed.
  if (picks[i].playerId === edit.playerId) return null;
  if (picks.some((p, j) => j !== i && p.playerId === edit.playerId)) return null;
  const next = [...picks];
  next[i] = { ...next[i], playerId: edit.playerId };
  return next;
}

export interface EditPreview {
  picks: DraftPick[];
  shifted: number; // picks that change hands as a result
  entering: string[]; // player ids joining my team
  leaving: string[]; // player ids leaving my team
}

// What an edit will actually do. `shifted` is the headline for an insert or a
// remove: it counts the picks behind the edit that get re-credited to another
// team. That re-attribution is the repair, not a side effect — but it can move
// players into and out of the user's own roster, which is alarming enough to
// be worth showing before they commit rather than after.
export function previewEdit(
  picks: DraftPick[],
  edit: PickEdit,
  teams: number,
  myTeamIndex: number,
): EditPreview | null {
  const next = applyEdit(picks, edit, teams);
  if (!next) return null;

  const before = new Map(picks.map((p) => [p.playerId, p.teamIndex]));
  const after = new Map(next.map((p) => [p.playerId, p.teamIndex]));

  let shifted = 0;
  for (const [id, team] of after) {
    const was = before.get(id);
    if (was !== undefined && was !== team) shifted += 1;
  }

  const entering: string[] = [];
  const leaving: string[] = [];
  for (const [id, team] of after) {
    if (team === myTeamIndex && before.get(id) !== myTeamIndex) entering.push(id);
  }
  for (const [id, team] of before) {
    if (team === myTeamIndex && after.get(id) !== myTeamIndex) leaving.push(id);
  }

  return { picks: next, shifted, entering, leaving };
}
