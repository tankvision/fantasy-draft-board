"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  DraftPick,
  DraftState,
  LeagueProfile,
  LeagueSettings,
  Player,
} from "@/lib/types";
import { DEFAULT_SETTINGS, EMPTY_DRAFT } from "@/lib/types";
import type { ImportedSheet } from "@/lib/sheet";
import { mergeSheet } from "@/lib/sheet";
import { ADSO_SHEET } from "@/lib/adso";
import { fetchPlayers } from "@/lib/adp";
import { attachValue } from "@/lib/value";
import { teamOnClock } from "@/lib/snake";
import type { PickEdit } from "@/lib/edits";
import { applyEdit } from "@/lib/edits";
import type { QbStarter } from "@/lib/sleeper";
import type { TeamSignal } from "@/lib/teamSignals";
import { buildTeamSignals } from "@/lib/teamSignals";

// Which panel is on screen. This lives in the store rather than in the page
// because search needs to steer it: jumping to a pick is only useful if the
// grid is actually the visible panel. Setting it from the click handler keeps
// that a single synchronous update instead of a cascade of effects.
export type View = "board" | "grid" | "value";
export type MobileTab = View | "target" | "queue" | "team";

const STORAGE_KEY = "draft-board:v2";
const LEGACY_KEY = "draft-board:v1";

// Undo depth. History is session-only and deliberately not persisted: a reload
// starts a clean timeline rather than offering to undo into a state the user
// has long since stopped thinking about.
const HISTORY_LIMIT = 30;

// `present` is the live draft; `past` holds prior states, newest last.
interface Timeline {
  present: DraftState;
  past: DraftState[];
}

interface PersistedState {
  version: 2;
  settings: LeagueSettings;
  draft: DraftState;
  profiles: LeagueProfile[];
  activeProfileId: string | null;
}

interface DraftContextValue {
  hydrated: boolean;
  settings: LeagueSettings;
  updateSettings: (partial: Partial<LeagueSettings>) => void;

  players: Player[]; // the ranked ADP pool — drives every ranked view
  // On an NFL roster but outside the ADP pool. Deliberately NOT merged into
  // `players`: ~950 unranked names would wreck Best Available and Positional
  // Value. Reachable through search only, and through `playersById` once one
  // has actually been drafted.
  deepPlayers: Player[];
  playersById: Map<string, Player>; // both pools, for resolving picks
  loading: boolean;
  error: string | null;
  reloadPlayers: (opts?: { fresh?: boolean }) => void;
  injuryUpdatedAt: string | null; // when the live injury overlay was applied
  refreshingInjuries: boolean;
  teamSignals: Map<string, TeamSignal>; // coaching / QB / volume context by team

  picks: DraftPick[];
  queue: string[];
  draftedIds: Set<string>;
  pickOf: Map<string, DraftPick>; // playerId -> the pick that took them
  currentPick: number;
  onClockTeam: number; // 0-based
  draftPlayer: (playerId: string) => void;
  draftFromQueue: () => void;
  toggleQueue: (playerId: string) => void;
  moveQueue: (playerId: string, dir: -1 | 1) => void;
  undo: () => void;
  canUndo: boolean;
  resetDraft: () => void;

  // Pick repair. Each renumbers everything behind it, which is the point:
  // a missed pick means every later pick was credited to the wrong team.
  replacePick: (pickNumber: number, playerId: string) => void;
  insertPick: (pickNumber: number, playerId: string) => void;
  removePick: (pickNumber: number) => void;

  view: View; // wide-layout panel
  setView: (v: View) => void;
  mobileTab: MobileTab; // narrow-layout panel
  setMobileTab: (t: MobileTab) => void;

  focusPick: number | null; // grid cell to scroll to and open (transient UI)
  locatePick: (pickNumber: number) => void;
  clearFocusPick: () => void;

  sheet: ImportedSheet | null; // the sheet in effect (bundled unless imported)
  sheetMatched: number; // players enriched by the current sheet
  importSheet: (sheet: ImportedSheet) => void;
  clearSheet: () => void;

  peekId: string | null; // player id shown in the peek modal (transient UI)
  openPeek: (playerId: string) => void;
  closePeek: () => void;

  profiles: LeagueProfile[];
  activeProfileId: string | null;
  saveProfile: (name: string) => void;
  loadProfile: (id: string) => void;
  deleteProfile: (id: string) => void;
}

const DraftContext = createContext<DraftContextValue | null>(null);

// Load persisted v2 state, migrating from the v1 shape if needed.
function loadPersisted(): PersistedState | null {
  if (typeof window === "undefined") return null;
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV2) return JSON.parse(rawV2) as PersistedState;

    const rawV1 = window.localStorage.getItem(LEGACY_KEY);
    if (rawV1) {
      const v1 = JSON.parse(rawV1) as {
        settings?: LeagueSettings;
        picks?: DraftPick[];
        profiles?: { id: string; name: string; settings: LeagueSettings }[];
        activeProfileId?: string | null;
      };
      return {
        version: 2,
        settings: v1.settings ?? DEFAULT_SETTINGS,
        draft: { picks: v1.picks ?? [], queue: [] },
        profiles: (v1.profiles ?? []).map((p) => ({
          ...p,
          draft: { ...EMPTY_DRAFT },
        })),
        activeProfileId: v1.activeProfileId ?? null,
      };
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

// Copy a draft for a profile snapshot. `sheet` MUST be carried along: dropping
// it here silently destroys an imported cheat sheet, because the profile-sync
// effect writes the (sheet-less) result straight back over the stored profile.
function cloneDraft(d: DraftState): DraftState {
  return {
    picks: [...d.picks],
    queue: [...d.queue],
    sheet: d.sheet ?? null,
  };
}

export function DraftProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<LeagueSettings>(DEFAULT_SETTINGS);
  const [timeline, setTimeline] = useState<Timeline>({
    present: { ...EMPTY_DRAFT },
    past: [],
  });
  const draft = timeline.present;
  const [profiles, setProfiles] = useState<LeagueProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);

  const [rawPlayers, setRawPlayers] = useState<Player[]>([]);
  const [deepPlayers, setDeepPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState({ key: 0, fresh: false });
  const [injuryUpdatedAt, setInjuryUpdatedAt] = useState<string | null>(null);
  const [refreshingInjuries, setRefreshingInjuries] = useState(false);
  const [qbStarters, setQbStarters] = useState<Record<string, QbStarter>>({});
  const [peekId, setPeekId] = useState<string | null>(null);
  const [focusPick, setFocusPick] = useState<number | null>(null);
  const [view, setView] = useState<View>("board");
  const [mobileTab, setMobileTab] = useState<MobileTab>("board");

  // Mutations that change the draft *record* go through `commit`, which pushes
  // the previous state onto the undo stack. Returning `prev` unchanged is a
  // no-op that records nothing, so a rejected edit doesn't burn an undo step.
  const commit = useCallback((fn: (prev: DraftState) => DraftState) => {
    setTimeline((cur) => {
      const next = fn(cur.present);
      if (next === cur.present) return cur;
      return {
        present: next,
        past: [...cur.past, cur.present].slice(-HISTORY_LIMIT),
      };
    });
  }, []);

  // Queue order and the attached sheet aren't part of the draft record, and
  // both are trivially reversible by hand. Keeping them off the undo stack is
  // what stops `u` un-starring a player when you meant to take back a pick.
  const setDraft = useCallback((fn: (prev: DraftState) => DraftState) => {
    setTimeline((cur) => {
      const next = fn(cur.present);
      return next === cur.present ? cur : { ...cur, present: next };
    });
  }, []);

  // Swap the draft out wholesale and drop the history with it — undoing across
  // a hydration or a league switch would restore another league's picks.
  const resetTimeline = useCallback(
    (d: DraftState) => setTimeline({ present: d, past: [] }),
    [],
  );

  // Hydrate once, on mount.
  useEffect(() => {
    const persisted = loadPersisted();
    if (persisted) {
      setSettings(persisted.settings ?? DEFAULT_SETTINGS);
      resetTimeline(persisted.draft ?? { ...EMPTY_DRAFT });
      setProfiles(persisted.profiles ?? []);
      setActiveProfileId(persisted.activeProfileId ?? null);
    }
    setHydrated(true);
  }, [resetTimeline]);

  // Keep the active profile's snapshot in sync with the working settings/draft,
  // so switching leagues never loses an in-progress draft.
  useEffect(() => {
    if (!hydrated || !activeProfileId) return;
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === activeProfileId ? { ...p, settings, draft } : p,
      ),
    );
  }, [hydrated, activeProfileId, settings, draft]);

  // Persist whenever anything relevant changes (after hydration).
  useEffect(() => {
    if (!hydrated) return;
    const state: PersistedState = {
      version: 2,
      settings,
      draft,
      profiles,
      activeProfileId,
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota / private-mode errors
    }
  }, [hydrated, settings, draft, profiles, activeProfileId]);

  // Fetch players whenever the data-affecting settings change.
  const { format, teams, year } = settings;
  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchPlayers({ ...DEFAULT_SETTINGS, format, teams, year }, {
      fresh: reload.fresh,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setRawPlayers(result.players);
          setDeepPlayers(result.deepPlayers);
          setInjuryUpdatedAt(result.injuryUpdatedAt);
          setQbStarters(result.qbStarters);
        }
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : "Failed to load players");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshingInjuries(false);
        }
      });
    return () => controller.abort();
  }, [hydrated, format, teams, year, reload]);

  // Recompute VBD value whenever roster/teams change (no refetch needed), then
  // merge any imported cheat sheet. `draft.sheet` identity is stable across
  // picks, so this doesn't recompute on every pick.
  //
  // The app ships with the ADSO sheet already applied, so the board shows real
  // values on first load. An imported sheet replaces it; "Clear sheet" reverts
  // to the bundle rather than to no sheet at all.
  const sheet = draft.sheet ?? ADSO_SHEET;
  const { players, sheetMatched } = useMemo(() => {
    const valued = attachValue(rawPlayers, settings);
    const { players: merged, matched } = mergeSheet(valued, sheet);
    return { players: merged, sheetMatched: matched };
  }, [rawPlayers, settings, sheet]);

  // Every player either pool knows about, for resolving a pick id to a player.
  // Components used to build this map six separate times over `players` alone,
  // which is why a drafted deep player would have rendered as a blank cell.
  const playersById = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.id, p);
    for (const p of deepPlayers) m.set(p.id, p);
    return m;
  }, [players, deepPlayers]);

  // Season-guarded inside buildTeamSignals: a mismatched year yields an empty
  // map, so stale curated coaching data never reaches the board.
  const teamSignals = useMemo(
    () => buildTeamSignals(qbStarters, settings.year),
    [qbStarters, settings.year],
  );

  const updateSettings = useCallback((partial: Partial<LeagueSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  // `fresh` forces the server past its injury cache — used by the board's
  // "Refresh injuries" button, so a draft-night refresh always hits ESPN.
  const reloadPlayers = useCallback(
    ({ fresh = false }: { fresh?: boolean } = {}) => {
      if (fresh) setRefreshingInjuries(true);
      setReload((r) => ({ key: r.key + 1, fresh }));
    },
    [],
  );

  const picks = draft.picks;
  const queue = draft.queue;

  const draftedIds = useMemo(
    () => new Set(picks.map((p) => p.playerId)),
    [picks],
  );

  // Lets any view answer "was this player taken, and where?" — which is what
  // turns search into a way of *finding* a mis-recorded pick, not just a way
  // of finding an available player.
  const pickOf = useMemo(() => {
    const m = new Map<string, DraftPick>();
    for (const p of picks) m.set(p.playerId, p);
    return m;
  }, [picks]);

  const currentPick = picks.length + 1;
  const onClockTeam = teamOnClock(currentPick, settings.teams);

  // Keep a live ref to teams so the pick action always uses current settings.
  const teamsRef = useRef(settings.teams);
  teamsRef.current = settings.teams;

  const draftPlayer = useCallback(
    (playerId: string) => {
      commit((prev) => {
        if (prev.picks.some((p) => p.playerId === playerId)) return prev;
        const pickNumber = prev.picks.length + 1;
        return {
          ...prev, // `sheet` lives here too — dropping it wipes an import
          picks: [
            ...prev.picks,
            {
              playerId,
              pickNumber,
              teamIndex: teamOnClock(pickNumber, teamsRef.current),
            },
          ],
          queue: prev.queue.filter((id) => id !== playerId), // auto-remove
        };
      });
    },
    [commit],
  );

  const toggleQueue = useCallback((playerId: string) => {
    setDraft((prev) => ({
      ...prev,
      queue: prev.queue.includes(playerId)
        ? prev.queue.filter((id) => id !== playerId)
        : [...prev.queue, playerId],
    }));
  }, [setDraft]);

  const moveQueue = useCallback((playerId: string, dir: -1 | 1) => {
    setDraft((prev) => {
      const i = prev.queue.indexOf(playerId);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.queue.length) return prev;
      const next = [...prev.queue];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...prev, queue: next };
    });
  }, [setDraft]);

  // Draft the top queued player that hasn't already been taken.
  const draftFromQueue = useCallback(() => {
    commit((prev) => {
      const drafted = new Set(prev.picks.map((p) => p.playerId));
      const nextId = prev.queue.find((id) => !drafted.has(id));
      if (!nextId) return prev;
      const pickNumber = prev.picks.length + 1;
      return {
        ...prev,
        picks: [
          ...prev.picks,
          {
            playerId: nextId,
            pickNumber,
            teamIndex: teamOnClock(pickNumber, teamsRef.current),
          },
        ],
        queue: prev.queue.filter((id) => id !== nextId),
      };
    });
  }, [commit]);

  // --- Pick repair ---------------------------------------------------------
  //
  // A board drifts from the live draft in three ways: the wrong player gets
  // recorded, a pick that happened gets missed, or one that didn't gets
  // entered. Undo only ever pops the tail, so it can't fix any of them without
  // destroying every correct pick behind the mistake. These edit in place.
  //
  // `renumber` re-attributes everything after the splice. For an insert that
  // shift *is* the repair: if a pick was missed, every later pick has been
  // credited to the wrong team ever since.

  // Every repair runs through the same pure `applyEdit` the preview uses, so
  // what the user is shown before committing is exactly what they get. A null
  // result means the edit was illegal (out of range, or it would duplicate a
  // player); returning `prev` unchanged makes that a silent no-op.
  const edit = useCallback(
    (e: PickEdit) => {
      commit((prev) => {
        const picks = applyEdit(prev.picks, e, teamsRef.current);
        if (!picks) return prev;
        const taken = e.kind === "remove" ? null : e.playerId;
        return {
          ...prev,
          picks,
          queue: taken ? prev.queue.filter((id) => id !== taken) : prev.queue,
        };
      });
    },
    [commit],
  );

  const replacePick = useCallback(
    (pickNumber: number, playerId: string) =>
      edit({ kind: "replace", pickNumber, playerId }),
    [edit],
  );
  const insertPick = useCallback(
    (pickNumber: number, playerId: string) =>
      edit({ kind: "insert", pickNumber, playerId }),
    [edit],
  );
  const removePick = useCallback(
    (pickNumber: number) => edit({ kind: "remove", pickNumber }),
    [edit],
  );

  // Undo now steps back through *any* recorded action, not just the last pick,
  // so a repair that turns out wrong costs one keystroke to take back.
  const undo = useCallback(
    () =>
      setTimeline((cur) => {
        const prev = cur.past[cur.past.length - 1];
        if (prev) return { present: prev, past: cur.past.slice(0, -1) };
        // History is session-only, so a reload leaves it empty while the draft
        // itself survives. Fall back to what undo meant before — pop the last
        // pick — so refreshing mid-draft never strands you with no way back.
        if (cur.present.picks.length === 0) return cur;
        return {
          ...cur,
          present: { ...cur.present, picks: cur.present.picks.slice(0, -1) },
        };
      }),
    [],
  );
  const canUndo = timeline.past.length > 0 || picks.length > 0;

  const resetDraft = useCallback(
    () => commit((prev) => (prev.picks.length ? { ...prev, picks: [] } : prev)),
    [commit],
  );

  const importSheet = useCallback(
    (s: ImportedSheet) => setDraft((prev) => ({ ...prev, sheet: s })),
    [setDraft],
  );
  const clearSheet = useCallback(
    () => setDraft((prev) => ({ ...prev, sheet: null })),
    [setDraft],
  );

  const openPeek = useCallback((playerId: string) => setPeekId(playerId), []);
  const closePeek = useCallback(() => setPeekId(null), []);

  // Search hands the grid a pick to jump to, and brings the grid to the front
  // at both breakpoints. The grid clears `focusPick` once the editor closes.
  const locatePick = useCallback((pickNumber: number) => {
    setPeekId(null);
    setFocusPick(pickNumber);
    setView("grid");
    setMobileTab("grid");
  }, []);
  const clearFocusPick = useCallback(() => setFocusPick(null), []);

  const saveProfile = useCallback(
    (name: string) => {
      setProfiles((prev) => {
        const existing = prev.find(
          (p) => p.name.toLowerCase() === name.toLowerCase(),
        );
        if (existing) {
          setActiveProfileId(existing.id);
          return prev.map((p) =>
            p.id === existing.id ? { ...p, settings, draft } : p,
          );
        }
        const profile: LeagueProfile = {
          id:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : String(Date.now()),
          name,
          settings: { ...settings },
          draft: cloneDraft(draft),
        };
        setActiveProfileId(profile.id);
        return [...prev, profile];
      });
    },
    [settings, draft],
  );

  const loadProfile = useCallback(
    (id: string) => {
      const profile = profiles.find((p) => p.id === id);
      if (!profile) return;
      setSettings({ ...profile.settings });
      resetTimeline(cloneDraft(profile.draft));
      setActiveProfileId(id);
    },
    [profiles, resetTimeline],
  );

  const deleteProfile = useCallback((id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    setActiveProfileId((cur) => (cur === id ? null : cur));
  }, []);

  const value = useMemo<DraftContextValue>(
    () => ({
      hydrated,
      settings,
      updateSettings,
      players,
      deepPlayers,
      playersById,
      loading,
      error,
      reloadPlayers,
      injuryUpdatedAt,
      refreshingInjuries,
      teamSignals,
      picks,
      queue,
      draftedIds,
      pickOf,
      currentPick,
      onClockTeam,
      draftPlayer,
      draftFromQueue,
      toggleQueue,
      moveQueue,
      undo,
      canUndo,
      resetDraft,
      replacePick,
      insertPick,
      removePick,
      view,
      setView,
      mobileTab,
      setMobileTab,
      focusPick,
      locatePick,
      clearFocusPick,
      sheet,
      sheetMatched,
      importSheet,
      clearSheet,
      peekId,
      openPeek,
      closePeek,
      profiles,
      activeProfileId,
      saveProfile,
      loadProfile,
      deleteProfile,
    }),
    [
      hydrated,
      settings,
      updateSettings,
      players,
      deepPlayers,
      playersById,
      loading,
      error,
      reloadPlayers,
      injuryUpdatedAt,
      refreshingInjuries,
      teamSignals,
      picks,
      queue,
      draftedIds,
      pickOf,
      currentPick,
      onClockTeam,
      draftPlayer,
      draftFromQueue,
      toggleQueue,
      moveQueue,
      undo,
      canUndo,
      resetDraft,
      replacePick,
      insertPick,
      removePick,
      view,
      setView,
      mobileTab,
      setMobileTab,
      focusPick,
      locatePick,
      clearFocusPick,
      sheet,
      sheetMatched,
      importSheet,
      clearSheet,
      peekId,
      openPeek,
      closePeek,
      profiles,
      activeProfileId,
      saveProfile,
      loadProfile,
      deleteProfile,
    ],
  );

  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftContextValue {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error("useDraft must be used within a DraftProvider");
  return ctx;
}
