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
import type { QbStarter } from "@/lib/sleeper";
import type { TeamSignal } from "@/lib/teamSignals";
import { buildTeamSignals } from "@/lib/teamSignals";

const STORAGE_KEY = "draft-board:v2";
const LEGACY_KEY = "draft-board:v1";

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

  players: Player[];
  loading: boolean;
  error: string | null;
  reloadPlayers: (opts?: { fresh?: boolean }) => void;
  injuryUpdatedAt: string | null; // when the live injury overlay was applied
  refreshingInjuries: boolean;
  teamSignals: Map<string, TeamSignal>; // coaching / QB / volume context by team

  picks: DraftPick[];
  queue: string[];
  draftedIds: Set<string>;
  currentPick: number;
  onClockTeam: number; // 0-based
  draftPlayer: (playerId: string) => void;
  draftFromQueue: () => void;
  toggleQueue: (playerId: string) => void;
  moveQueue: (playerId: string, dir: -1 | 1) => void;
  undo: () => void;
  resetDraft: () => void;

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
  const [draft, setDraft] = useState<DraftState>({ ...EMPTY_DRAFT });
  const [profiles, setProfiles] = useState<LeagueProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);

  const [rawPlayers, setRawPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState({ key: 0, fresh: false });
  const [injuryUpdatedAt, setInjuryUpdatedAt] = useState<string | null>(null);
  const [refreshingInjuries, setRefreshingInjuries] = useState(false);
  const [qbStarters, setQbStarters] = useState<Record<string, QbStarter>>({});
  const [peekId, setPeekId] = useState<string | null>(null);

  // Hydrate once, on mount.
  useEffect(() => {
    const persisted = loadPersisted();
    if (persisted) {
      setSettings(persisted.settings ?? DEFAULT_SETTINGS);
      setDraft(persisted.draft ?? { ...EMPTY_DRAFT });
      setProfiles(persisted.profiles ?? []);
      setActiveProfileId(persisted.activeProfileId ?? null);
    }
    setHydrated(true);
  }, []);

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

  const currentPick = picks.length + 1;
  const onClockTeam = teamOnClock(currentPick, settings.teams);

  // Keep a live ref to teams so the pick action always uses current settings.
  const teamsRef = useRef(settings.teams);
  teamsRef.current = settings.teams;

  const draftPlayer = useCallback((playerId: string) => {
    setDraft((prev) => {
      if (prev.picks.some((p) => p.playerId === playerId)) return prev;
      const pickNumber = prev.picks.length + 1;
      return {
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
  }, []);

  const toggleQueue = useCallback((playerId: string) => {
    setDraft((prev) => ({
      ...prev,
      queue: prev.queue.includes(playerId)
        ? prev.queue.filter((id) => id !== playerId)
        : [...prev.queue, playerId],
    }));
  }, []);

  const moveQueue = useCallback((playerId: string, dir: -1 | 1) => {
    setDraft((prev) => {
      const i = prev.queue.indexOf(playerId);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.queue.length) return prev;
      const next = [...prev.queue];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...prev, queue: next };
    });
  }, []);

  // Draft the top queued player that hasn't already been taken.
  const draftFromQueue = useCallback(() => {
    setDraft((prev) => {
      const drafted = new Set(prev.picks.map((p) => p.playerId));
      const nextId = prev.queue.find((id) => !drafted.has(id));
      if (!nextId) return prev;
      const pickNumber = prev.picks.length + 1;
      return {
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
  }, []);

  const undo = useCallback(
    () =>
      setDraft((prev) => ({ ...prev, picks: prev.picks.slice(0, -1) })),
    [],
  );
  const resetDraft = useCallback(
    () => setDraft((prev) => ({ ...prev, picks: [] })),
    [],
  );

  const importSheet = useCallback(
    (s: ImportedSheet) => setDraft((prev) => ({ ...prev, sheet: s })),
    [],
  );
  const clearSheet = useCallback(
    () => setDraft((prev) => ({ ...prev, sheet: null })),
    [],
  );

  const openPeek = useCallback((playerId: string) => setPeekId(playerId), []);
  const closePeek = useCallback(() => setPeekId(null), []);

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
      setDraft(cloneDraft(profile.draft));
      setActiveProfileId(id);
    },
    [profiles],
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
      loading,
      error,
      reloadPlayers,
      injuryUpdatedAt,
      refreshingInjuries,
      teamSignals,
      picks,
      queue,
      draftedIds,
      currentPick,
      onClockTeam,
      draftPlayer,
      draftFromQueue,
      toggleQueue,
      moveQueue,
      undo,
      resetDraft,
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
      loading,
      error,
      reloadPlayers,
      injuryUpdatedAt,
      refreshingInjuries,
      teamSignals,
      picks,
      queue,
      draftedIds,
      currentPick,
      onClockTeam,
      draftPlayer,
      draftFromQueue,
      toggleQueue,
      moveQueue,
      undo,
      resetDraft,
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
