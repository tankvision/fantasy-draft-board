"use client";

import { useState } from "react";
import { useDraft } from "@/lib/store";
import {
  SCORING_LABELS,
  type RosterSlots,
  type ScoringFormat,
} from "@/lib/types";
import ImportSheet from "@/components/ImportSheet";

const TEAM_OPTIONS = [8, 10, 12, 14];
const FORMAT_OPTIONS: ScoringFormat[] = ["ppr", "half-ppr", "standard", "2qb"];
const ROSTER_KEYS: (keyof RosterSlots)[] = [
  "QB",
  "RB",
  "WR",
  "TE",
  "FLEX",
  "K",
  "DEF",
  "BENCH",
];

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
        {label}
      </span>
      {children}
    </label>
  );
}

/**
 * Number input that tolerates half-typed values.
 *
 * A controlled `<input type="number">` that clamps on every keystroke is
 * unusable: clearing it makes `e.target.value` an empty string, `Number("")`
 * is 0, and a `Math.max(min, ...)` floor snaps it straight back to `min`. The
 * field can never be emptied, so it reads as frozen — you could not change the
 * draft slot off 1.
 *
 * Instead we keep the raw text locally while editing, commit only values that
 * are already in range, and clamp once on blur. Out-of-range or empty input is
 * left alone as you type and resolved when you leave the field.
 */
function NumberField({
  value,
  min,
  max,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null); // null = not editing

  return (
    <input
      type="number"
      className={inputCls}
      value={draft ?? String(value)}
      min={min}
      max={max}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const n = Number(raw);
        if (raw !== "" && Number.isFinite(n) && n >= min && n <= max) {
          onCommit(n); // in range already — apply live
        }
      }}
      onBlur={() => {
        if (draft !== null) {
          const n = Number(draft);
          // Empty or nonsense reverts; anything else gets clamped now.
          if (draft !== "" && Number.isFinite(n)) {
            onCommit(Math.min(Math.max(min, n), max));
          }
          setDraft(null);
        }
      }}
    />
  );
}

const inputCls =
  "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950";

export default function SettingsPanel() {
  const {
    settings,
    updateSettings,
    profiles,
    activeProfileId,
    saveProfile,
    loadProfile,
    deleteProfile,
    reloadPlayers,
    loading,
    sheet,
    sheetMatched,
  } = useDraft();

  const [profileName, setProfileName] = useState("");
  const [importOpen, setImportOpen] = useState(false);

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Teams">
          <select
            className={inputCls}
            value={settings.teams}
            onChange={(e) => {
              const teams = Number(e.target.value);
              updateSettings({
                teams,
                myTeamSlot: Math.min(settings.myTeamSlot, teams),
              });
            }}
          >
            {TEAM_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t} teams
              </option>
            ))}
          </select>
        </Field>

        <Field label="Scoring">
          <select
            className={inputCls}
            value={settings.format}
            onChange={(e) =>
              updateSettings({ format: e.target.value as ScoringFormat })
            }
          >
            {FORMAT_OPTIONS.map((f) => (
              <option key={f} value={f}>
                {SCORING_LABELS[f]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Season">
          <NumberField
            value={settings.year}
            min={2015}
            max={2100}
            onCommit={(year) => updateSettings({ year })}
          />
        </Field>

        <Field label="My Draft Slot">
          {/* A dropdown, not a number box: the slot is always 1..teams, so
              there is nothing to type and nothing to clamp. */}
          <select
            className={inputCls}
            value={settings.myTeamSlot}
            onChange={(e) =>
              updateSettings({ myTeamSlot: Number(e.target.value) })
            }
          >
            {Array.from({ length: settings.teams }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                Pick {n}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">
          Roster slots
        </p>
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
          {ROSTER_KEYS.map((key) => (
            <Field key={key} label={key}>
              <NumberField
                value={settings.roster[key]}
                min={0}
                max={20}
                onCommit={(n) =>
                  updateSettings({
                    roster: { ...settings.roster, [key]: n },
                  })
                }
              />
            </Field>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <Field label="Saved leagues">
          <select
            className={inputCls}
            value={activeProfileId ?? ""}
            onChange={(e) => {
              if (e.target.value) loadProfile(e.target.value);
            }}
          >
            <option value="">— select —</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Save current as">
          <input
            className={inputCls}
            placeholder="League name"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
          />
        </Field>

        <button
          onClick={() => {
            const name = profileName.trim();
            if (name) {
              saveProfile(name);
              setProfileName("");
            }
          }}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Save league
        </button>

        {activeProfileId && (
          <button
            onClick={() => deleteProfile(activeProfileId)}
            className="rounded-md bg-rose-100 px-3 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:hover:bg-rose-900"
          >
            Delete
          </button>
        )}

        <button
          onClick={() => setImportOpen(true)}
          className="ml-auto rounded-md bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          {sheet ? `📄 Sheet: ${sheetMatched} matched` : "📄 Import cheat sheet"}
        </button>

        <button
          onClick={() => reloadPlayers()}
          disabled={loading}
          className="rounded-md bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          {loading ? "Loading…" : "↻ Reload ADP"}
        </button>
      </div>

      <p className="mt-3 text-xs text-zinc-400">
        Switching a saved league loads its settings and starts a fresh draft.
        Changing teams, scoring, or season reloads live ADP data. Import a CSV
        cheat sheet to drive the board with your own values, tiers, and
        projections.
      </p>

      {importOpen && <ImportSheet onClose={() => setImportOpen(false)} />}
    </section>
  );
}
