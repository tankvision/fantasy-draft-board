// Snake-draft ordering helpers. All pick numbers are 1-based overall picks.

// 0-based index of the team on the clock for a given overall pick.
export function teamOnClock(pickNumber: number, teams: number): number {
  const round = Math.floor((pickNumber - 1) / teams); // 0-based round
  const idxInRound = (pickNumber - 1) % teams;
  // Even rounds (0, 2, ...) go left-to-right; odd rounds snake back.
  return round % 2 === 0 ? idxInRound : teams - 1 - idxInRound;
}

// Human-friendly round + pick-in-round (both 1-based) for an overall pick.
export function roundAndSlot(
  pickNumber: number,
  teams: number,
): { round: number; slotInRound: number } {
  return {
    round: Math.floor((pickNumber - 1) / teams) + 1,
    slotInRound: ((pickNumber - 1) % teams) + 1,
  };
}

// The next overall pick number belonging to a given 0-based team, at or after
// `fromPick`. Used to tell the user when their next turn comes up.
export function nextPickForTeam(
  teamIndex: number,
  teams: number,
  fromPick: number,
): number {
  let pick = Math.max(1, fromPick);
  while (teamOnClock(pick, teams) !== teamIndex) pick += 1;
  return pick;
}
