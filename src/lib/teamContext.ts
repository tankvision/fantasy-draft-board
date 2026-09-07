// Per-team draft context for the 2026 season.
//
// SOURCES — three, deliberately kept apart:
//
//  1. Coaching CHANGES, play-caller, and pass/pace projections come from
//     `inspo/NFL Coaching Changes 2026_ Who's Set to Benefit in Fantasy_.pdf`
//     (Draft Sharks, Kevin English, Aug 3 2026), covering all 21 teams that
//     changed a HC or OC. Transcribed from the article, not from model
//     knowledge. The article only names a play-caller for 28 teams; the last
//     four (CLE, LAC, NYJ, TB) come from ESPN's "what to know on all 32 NFL
//     playcallers", checked on 2026-09-07. Still nothing here is guessed: a
//     team with no stated play-caller stays undefined.
//
//  2. The FULL HC/OC roster — every team, changed or not — comes from
//     `inspo/Current NFL Head Coaches and Coordinator List 2026.pdf`, checked
//     on 2026-09-07 (`STAFF_VERIFIED`). That check contradicted nothing in
//     source 1: all 21 changes still stand five weeks on. What it added is the
//     other 11 staffs, so an absent badge now means "verified continuity"
//     rather than "no data". That PDF's text layer drops fi/fl ligatures, so
//     names carrying them were restored by hand (Hafley, O'Connell).
//
//  3. `qb2025Passers` is derived from ESPN's 2025 team passing leaders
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
// `STAFF_VERIFIED` is what the board reports, so re-check it and move the date
// rather than letting the UI imply a freshness it does not have.

export const TEAM_CONTEXT_SEASON = 2026;

/** ISO date the HC/OC roster was last checked against a current source. */
export const STAFF_VERIFIED = "2026-09-07";

export interface CoachChange {
  name: string;
  isNew: boolean;
}

export interface TeamContextEntry {
  /** Present for all 32 teams; `isNew` marks the ones who changed. */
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
    headCoach: { name: "Dave Canales", isNew: false },
    offCoord: { name: "Brad Idzik", isNew: false },
    qb2025Passers: ["Bryce Young"],
  },
  CHI: {
    headCoach: { name: "Ben Johnson", isNew: false },
    offCoord: { name: "Press Taylor", isNew: true },
    playCaller: "HC",
    pass2025: 58.2, pass2026: 54.7, plays2025: 64.8, plays2026: 64.6,
    qb2025Passers: ["Caleb Williams"],
  },
  CIN: {
    headCoach: { name: "Zac Taylor", isNew: false },
    offCoord: { name: "Dan Pitcher", isNew: false },
    qb2025Passers: ["Joe Burrow", "Joe Flacco", "Jake Browning"],
  },
  CLE: {
    headCoach: { name: "Todd Monken", isNew: true },
    offCoord: { name: "Travis Switzer", isNew: true },
    playCaller: "HC",
    pass2025: 62.2, pass2026: 57.8, plays2025: 60.5, plays2026: 60.4,
    qb2025Passers: ["Shedeur Sanders", "Dillon Gabriel", "Joe Flacco"],
  },
  DAL: {
    headCoach: { name: "Brian Schottenheimer", isNew: false },
    offCoord: { name: "Klayton Adams", isNew: false },
    qb2025Passers: ["Dak Prescott"],
  },
  DEN: {
    headCoach: { name: "Sean Payton", isNew: false },
    offCoord: { name: "Davis Webb", isNew: true },
    playCaller: "OC",
    pass2025: 61.6, pass2026: 57.8, plays2025: 64.1, plays2026: 63,
    qb2025Passers: ["Bo Nix"],
  },
  DET: {
    headCoach: { name: "Dan Campbell", isNew: false },
    offCoord: { name: "Drew Petzing", isNew: true },
    playCaller: "OC",
    pass2025: 58.9, pass2026: 55.8, plays2025: 62.4, plays2026: 63.4,
    qb2025Passers: ["Jared Goff"],
  },
  GB: {
    headCoach: { name: "Matt LaFleur", isNew: false },
    offCoord: { name: "Adam Stenavich", isNew: false },
    qb2025Passers: ["Jordan Love", "Malik Willis"],
  },
  HOU: {
    headCoach: { name: "DeMeco Ryans", isNew: false },
    offCoord: { name: "Nick Caley", isNew: false },
    qb2025Passers: ["C.J. Stroud", "Davis Mills"],
  },
  IND: {
    headCoach: { name: "Shane Steichen", isNew: false },
    offCoord: { name: "Jim Bob Cooter", isNew: false },
    qb2025Passers: ["Daniel Jones", "Philip Rivers", "Riley Leonard"],
  },
  JAX: {
    headCoach: { name: "Liam Coen", isNew: false },
    offCoord: { name: "Grant Udinski", isNew: false },
    qb2025Passers: ["Trevor Lawrence"],
  },
  KC: {
    headCoach: { name: "Andy Reid", isNew: false },
    offCoord: { name: "Eric Bieniemy", isNew: true },
    playCaller: "HC",
    pass2025: 64.9, pass2026: 58.5, plays2025: 62.4, plays2026: 64,
    qb2025Passers: ["Patrick Mahomes"],
  },
  LAC: {
    headCoach: { name: "Jim Harbaugh", isNew: false },
    offCoord: { name: "Mike McDaniel", isNew: true },
    playCaller: "OC",
    pass2025: 62.6, pass2026: 57.2, plays2025: 64.4, plays2026: 62,
    qb2025Passers: ["Justin Herbert"],
  },
  LAR: {
    headCoach: { name: "Sean McVay", isNew: false },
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
    headCoach: { name: "Kevin O'Connell", isNew: false },
    offCoord: { name: "Wes Phillips", isNew: false },
    qb2025Passers: ["J.J. McCarthy", "Carson Wentz", "Max Brosmer"],
  },
  NE: {
    headCoach: { name: "Mike Vrabel", isNew: false },
    offCoord: { name: "Josh McDaniels", isNew: false },
    qb2025Passers: ["Drake Maye"],
  },
  NO: {
    headCoach: { name: "Kellen Moore", isNew: false },
    offCoord: { name: "Doug Nussmeier", isNew: false },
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
    headCoach: { name: "Aaron Glenn", isNew: false },
    offCoord: { name: "Frank Reich", isNew: true },
    playCaller: "OC",
    pass2025: 60.6, pass2026: 56.5, plays2025: 59.1, plays2026: 61,
    qb2025Passers: ["Justin Fields", "Tyrod Taylor", "Brady Cook"],
  },
  PHI: {
    headCoach: { name: "Nick Sirianni", isNew: false },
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
    headCoach: { name: "Mike Macdonald", isNew: false },
    offCoord: { name: "Brian Fleury", isNew: true },
    playCaller: "OC",
    pass2025: 51.4, pass2026: 51.9, plays2025: 59.7, plays2026: 60.9,
    qb2025Passers: ["Sam Darnold"],
  },
  SF: {
    headCoach: { name: "Kyle Shanahan", isNew: false },
    offCoord: { name: "Klay Kubiak", isNew: false },
    qb2025Passers: ["Brock Purdy", "Mac Jones"],
  },
  TB: {
    headCoach: { name: "Todd Bowles", isNew: false },
    offCoord: { name: "Zac Robinson", isNew: true },
    playCaller: "OC",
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
    headCoach: { name: "Dan Quinn", isNew: false },
    offCoord: { name: "David Blough", isNew: true },
    playCaller: "OC",
    pass2025: 57.6, pass2026: 52, plays2025: 58.2, plays2026: 62,
    qb2025Passers: ["Marcus Mariota", "Jayden Daniels", "Josh Johnson"],
  },
};
