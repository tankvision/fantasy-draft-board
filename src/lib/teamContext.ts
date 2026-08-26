// Per-team draft context for the 2026 season.
//
// SOURCES — two, deliberately kept apart:
//
//  1. Coaching changes, play-caller, and pass/pace projections come from
//     `inspo/NFL Coaching Changes 2026_ Who's Set to Benefit in Fantasy_.pdf`
//     (Draft Sharks, Kevin English, Aug 3 2026), covering all 21 teams that
//     changed a HC or OC. Transcribed from the article, not from model
//     knowledge. `playCaller` is only set where the article states it outright;
//     CLE, LAC, NYJ and TB are left undefined rather than guessed at.
//
//  2. `qb2025Passers` is derived from ESPN's 2025 team passing leaders
//     (top three per team, filtered to 300+ yards) rather than written by hand.
//     It is a LIST, not a single starter, on purpose: using only the yardage
//     leader misidentifies teams whose starter missed time — Washington's 2025
//     leader was Marcus Mariota, which would have falsely flagged Jayden
//     Daniels as a new starter in 2026.
//
// This file is a static snapshot and cannot self-correct. The season stamp is
// enforced in `@/lib/teamSignals`, which returns nothing at all when the league
// year does not match, so the board goes quiet instead of showing stale staff.
//
// VERIFY BEFORE DRAFT DAY: coaching situations can change after publication.

export const TEAM_CONTEXT_SEASON = 2026;

export interface CoachChange {
  name: string;
  isNew: boolean;
}

export interface TeamContextEntry {
  headCoach?: CoachChange;
  offCoord?: CoachChange;
  /** Who actually calls plays. Undefined where the source doesn't say. */
  playCaller?: "HC" | "OC";
  /** Team pass rate, percent. 2026 is a projection. */
  pass2025?: number;
  pass2026?: number;
  /** Offensive plays per game. 2026 is a projection. */
  plays2025?: number;
  plays2026?: number;
  /** Everyone who threw for 300+ yards for this team in 2025, most first. */
  qb2025Passers?: string[];
  note?: string;
}

export const TEAM_CONTEXT: Record<string, TeamContextEntry> = {
  ARI: {
    headCoach: { name: "Mike LaFleur", isNew: true },
    offCoord: { name: "Nathaniel Hackett", isNew: true },
    playCaller: "HC",
    pass2025: 69.4, pass2026: 58, plays2025: 63.1, plays2026: 62.2,
    qb2025Passers: ["Jacoby Brissett", "Kyler Murray"],
  },
  ATL: {
    headCoach: { name: "Kevin Stefanski", isNew: true },
    offCoord: { name: "Tommy Rees", isNew: true },
    playCaller: "OC",
    pass2025: 55.9, pass2026: 54.1, plays2025: 61.6, plays2026: 62.3,
    qb2025Passers: ["Michael Penix Jr.", "Kirk Cousins"],
  },
  BAL: {
    headCoach: { name: "Jesse Minter", isNew: true },
    offCoord: { name: "Declan Doyle", isNew: true },
    playCaller: "OC",
    pass2025: 51.7, pass2026: 50.5, plays2025: 57.3, plays2026: 62.4,
    qb2025Passers: ["Lamar Jackson", "Tyler Huntley", "Cooper Rush"],
  },
  BUF: {
    headCoach: { name: "Joe Brady", isNew: true },
    offCoord: { name: "Pete Carmichael Jr.", isNew: true },
    playCaller: "HC",
    pass2025: 54.1, pass2026: 51.2, plays2025: 63.6, plays2026: 63,
    qb2025Passers: ["Josh Allen", "Mitchell Trubisky"],
  },
  CAR: {
    qb2025Passers: ["Bryce Young"],
  },
  CHI: {
    offCoord: { name: "Press Taylor", isNew: true },
    playCaller: "HC",
    pass2025: 58.2, pass2026: 54.7, plays2025: 64.8, plays2026: 64.6,
    qb2025Passers: ["Caleb Williams"],
  },
  CIN: {
    qb2025Passers: ["Joe Burrow", "Joe Flacco", "Jake Browning"],
  },
  CLE: {
    headCoach: { name: "Todd Monken", isNew: true },
    offCoord: { name: "Travis Switzer", isNew: true },
    pass2025: 62.2, pass2026: 57.8, plays2025: 60.5, plays2026: 60.4,
    qb2025Passers: ["Shedeur Sanders", "Dillon Gabriel", "Joe Flacco"],
  },
  DAL: {
    qb2025Passers: ["Dak Prescott"],
  },
  DEN: {
    offCoord: { name: "Davis Webb", isNew: true },
    playCaller: "OC",
    pass2025: 61.6, pass2026: 57.8, plays2025: 64.1, plays2026: 63,
    qb2025Passers: ["Bo Nix"],
  },
  DET: {
    offCoord: { name: "Drew Petzing", isNew: true },
    playCaller: "OC",
    pass2025: 58.9, pass2026: 55.8, plays2025: 62.4, plays2026: 63.4,
    qb2025Passers: ["Jared Goff"],
  },
  GB: {
    qb2025Passers: ["Jordan Love", "Malik Willis"],
  },
  HOU: {
    qb2025Passers: ["C.J. Stroud", "Davis Mills"],
  },
  IND: {
    qb2025Passers: ["Daniel Jones", "Philip Rivers", "Riley Leonard"],
  },
  JAX: {
    qb2025Passers: ["Trevor Lawrence"],
  },
  KC: {
    offCoord: { name: "Eric Bieniemy", isNew: true },
    playCaller: "HC",
    pass2025: 64.9, pass2026: 58.5, plays2025: 62.4, plays2026: 64,
    qb2025Passers: ["Patrick Mahomes"],
  },
  LAC: {
    offCoord: { name: "Mike McDaniel", isNew: true },
    pass2025: 62.6, pass2026: 57.2, plays2025: 64.4, plays2026: 62,
    qb2025Passers: ["Justin Herbert"],
  },
  LAR: {
    offCoord: { name: "Nate Scheelhaase", isNew: true },
    playCaller: "HC",
    pass2025: 57.8, pass2026: 57.2, plays2025: 63.8, plays2026: 63.3,
    qb2025Passers: ["Matthew Stafford"],
  },
  LV: {
    headCoach: { name: "Klint Kubiak", isNew: true },
    offCoord: { name: "Andrew Janocko", isNew: true },
    playCaller: "HC",
    pass2025: 63.5, pass2026: 57.2, plays2025: 55.7, plays2026: 60.5,
    qb2025Passers: ["Geno Smith"],
  },
  MIA: {
    headCoach: { name: "Jeff Hafley", isNew: true },
    offCoord: { name: "Bobby Slowik", isNew: true },
    playCaller: "OC",
    pass2025: 56.1, pass2026: 47.6, plays2025: 55.7, plays2026: 59.5,
    qb2025Passers: ["Tua Tagovailoa", "Quinn Ewers"],
  },
  MIN: {
    qb2025Passers: ["J.J. McCarthy", "Carson Wentz", "Max Brosmer"],
  },
  NE: {
    qb2025Passers: ["Drake Maye"],
  },
  NO: {
    qb2025Passers: ["Tyler Shough", "Spencer Rattler"],
  },
  NYG: {
    headCoach: { name: "John Harbaugh", isNew: true },
    offCoord: { name: "Matt Nagy", isNew: true },
    playCaller: "OC",
    pass2025: 57.6, pass2026: 54, plays2025: 63.8, plays2026: 62.1,
    qb2025Passers: ["Jaxson Dart", "Russell Wilson", "Jameis Winston"],
  },
  NYJ: {
    offCoord: { name: "Frank Reich", isNew: true },
    pass2025: 60.6, pass2026: 56.5, plays2025: 59.1, plays2026: 61,
    qb2025Passers: ["Justin Fields", "Tyrod Taylor", "Brady Cook"],
  },
  PHI: {
    offCoord: { name: "Sean Mannion", isNew: true },
    playCaller: "OC",
    pass2025: 57, pass2026: 51.6, plays2025: 59.3, plays2026: 62.1,
    qb2025Passers: ["Jalen Hurts"],
  },
  PIT: {
    headCoach: { name: "Mike McCarthy", isNew: true },
    offCoord: { name: "Brian Angelichio", isNew: true },
    playCaller: "HC",
    pass2025: 60.1, pass2026: 58.7, plays2025: 58.1, plays2026: 62.6,
    qb2025Passers: ["Aaron Rodgers", "Mason Rudolph"],
  },
  SEA: {
    offCoord: { name: "Brian Fleury", isNew: true },
    playCaller: "OC",
    pass2025: 51.4, pass2026: 51.9, plays2025: 59.7, plays2026: 60.9,
    qb2025Passers: ["Sam Darnold"],
  },
  SF: {
    qb2025Passers: ["Brock Purdy", "Mac Jones"],
  },
  TB: {
    offCoord: { name: "Zac Robinson", isNew: true },
    pass2025: 59.8, pass2026: 55.2, plays2025: 62.8, plays2026: 62.7,
    qb2025Passers: ["Baker Mayfield"],
  },
  TEN: {
    headCoach: { name: "Robert Saleh", isNew: true },
    offCoord: { name: "Brian Daboll", isNew: true },
    playCaller: "OC",
    pass2025: 64.6, pass2026: 58, plays2025: 59, plays2026: 62.4,
    qb2025Passers: ["Cam Ward"],
  },
  WAS: {
    offCoord: { name: "David Blough", isNew: true },
    playCaller: "OC",
    pass2025: 57.6, pass2026: 52, plays2025: 58.2, plays2026: 62,
    qb2025Passers: ["Marcus Mariota", "Jayden Daniels", "Josh Johnson"],
  },
};
