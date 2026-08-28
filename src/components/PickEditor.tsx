"use client";

import { useMemo, useState } from "react";
import { useDraft } from "@/lib/store";
import type { PickEdit } from "@/lib/edits";
import { previewEdit } from "@/lib/edits";
import { roundAndSlot, teamOnClock } from "@/lib/snake";
import PlayerSearchList, { useSearchHits } from "@/components/PlayerSearchList";

// Repairs one pick. Opened from a Draft Grid cell while edit mode is on.
//
// Nothing commits until the user confirms, and confirmation always shows the
// blast radius first — an insert re-credits every pick behind it, which is the
// whole point but also rewrites a chunk of the grid the user was reading.

type Mode = "menu" | "replace" | "insert" | "add";

export default function PickEditor({
  pickNumber,
  onClose,
}: {
  pickNumber: number;
  onClose: () => void;
}) {
  const {
    picks,
    players,
    settings,
    replacePick,
    insertPick,
    removePick,
    draftPlayer,
  } = useDraft();

  const existing = picks[pickNumber - 1] ?? null;
  const [mode, setMode] = useState<Mode>(existing ? "menu" : "add");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<PickEdit | null>(null);

  const hits = useSearchHits(query);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const current = existing ? byId.get(existing.playerId) ?? null : null;
  const { round, slotInRound } = roundAndSlot(pickNumber, settings.teams);
  const label = `${round}.${String(slotInRound).padStart(2, "0")}`;

  // Recomputed from the same pure helper the commit uses, so the numbers here
  // can't drift from what actually happens.
  const preview = useMemo(
    () =>
      pending
        ? previewEdit(picks, pending, settings.teams, settings.myTeamSlot - 1)
        : null,
    [pending, picks, settings.teams, settings.myTeamSlot],
  );

  function commit() {
    if (!pending) return;
    if (pending.kind === "replace")
      replacePick(pending.pickNumber, pending.playerId);
    else if (pending.kind === "insert")
      insertPick(pending.pickNumber, pending.playerId);
    else removePick(pending.pickNumber);
    onClose();
  }

  function nameOf(id: string) {
    return byId.get(id)?.name ?? "a player";
  }

  const pendingPlayer =
    pending && pending.kind !== "remove" ? byId.get(pending.playerId) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-xl border border-zinc-200 bg-white shadow-xl sm:rounded-xl dark:border-zinc-700 dark:bg-zinc-900"
        role="dialog"
        aria-label={`Edit pick ${label}`}
      >
        {/* Header */}
        <div className="flex items-center gap-2 border-b border-zinc-200 p-3 dark:border-zinc-800">
          <span className="rounded bg-zinc-900 px-2 py-1 text-sm font-bold tabular-nums text-white dark:bg-white dark:text-zinc-900">
            {label}
          </span>
          <div className="min-w-0 flex-1">
            {current ? (
              <>
                <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {current.name}
                </p>
                <p className="truncate text-xs text-zinc-500">
                  {current.position} · {current.team} · Team{" "}
                  {existing!.teamIndex + 1}
                </p>
              </>
            ) : (
              <p className="text-sm font-medium text-zinc-500">
                Empty — Team {teamOnClock(pickNumber, settings.teams) + 1} on the
                clock
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded p-2 text-lg leading-none text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Confirmation, once something is pending */}
        {pending && preview && (
          <div className="border-b border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
            <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
              {pending.kind === "remove" &&
                `Delete ${current?.name ?? "this pick"} from ${label}.`}
              {pending.kind === "replace" &&
                `Replace ${current?.name ?? "this pick"} with ${pendingPlayer?.name}.`}
              {pending.kind === "insert" &&
                `Insert ${pendingPlayer?.name} at ${label}, pushing everything back one.`}
            </p>
            <ul className="mt-1.5 flex flex-col gap-0.5 text-xs text-amber-800 dark:text-amber-300">
              {preview.shifted > 0 && (
                <li>
                  <strong>{preview.shifted}</strong> later pick
                  {preview.shifted === 1 ? "" : "s"} change hands
                </li>
              )}
              {preview.entering.length > 0 && (
                <li>
                  Joins your team: {preview.entering.map(nameOf).join(", ")}
                </li>
              )}
              {preview.leaving.length > 0 && (
                <li>
                  Leaves your team: {preview.leaving.map(nameOf).join(", ")}
                </li>
              )}
              {preview.shifted === 0 &&
                preview.entering.length === 0 &&
                preview.leaving.length === 0 && <li>No other picks affected.</li>}
            </ul>
            <div className="mt-2.5 flex gap-2">
              <button
                onClick={commit}
                className="rounded-md bg-amber-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-amber-700 active:scale-95"
              >
                Confirm
              </button>
              <button
                onClick={() => setPending(null)}
                className="rounded-md bg-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 active:scale-95 dark:bg-zinc-800 dark:text-zinc-200"
              >
                Cancel
              </button>
              <span className="self-center text-xs text-amber-700 dark:text-amber-400">
                Undo (u) takes this back
              </span>
            </div>
          </div>
        )}

        {/* Action menu */}
        {!pending && mode === "menu" && (
          <div className="flex flex-col gap-1.5 p-3">
            <EditAction
              icon="⇄"
              title="Replace this player"
              desc="The pick happened, you recorded the wrong player."
              onClick={() => setMode("replace")}
            />
            <EditAction
              icon="⤵"
              title="Insert a missed pick here"
              desc="A pick happened before this one and wasn't recorded. Everything behind it shifts back one."
              onClick={() => setMode("insert")}
            />
            <EditAction
              icon="🗑"
              title="Delete this pick"
              desc="This pick never happened. Everything behind it moves up one."
              danger
              onClick={() => setPending({ kind: "remove", pickNumber })}
            />
          </div>
        )}

        {/* Player picker for replace / insert / add */}
        {!pending && mode !== "menu" && (
          <>
            <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">
                {mode === "replace"
                  ? `Who was actually taken at ${label}?`
                  : mode === "insert"
                    ? `Who was missed before ${label}?`
                    : `Who was taken at ${label}?`}
              </p>

              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search players…"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              <PlayerSearchList
                hits={hits}
                disableDrafted
                emptyLabel={
                  query.trim() ? "No players match." : "Start typing a name."
                }
                onSelect={({ player }) => {
                  if (mode === "add") {
                    // The next empty cell is just a normal pick.
                    draftPlayer(player.id);
                    onClose();
                    return;
                  }
                  setPending({
                    kind: mode === "replace" ? "replace" : "insert",
                    pickNumber,
                    playerId: player.id,
                  });
                }}
              />
            </div>
            {mode !== "add" && (
              <div className="border-t border-zinc-200 p-2 dark:border-zinc-800">
                <button
                  onClick={() => setMode("menu")}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  ← Back
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function EditAction({
  icon,
  title,
  desc,
  danger,
  onClick,
}: {
  icon: string;
  title: string;
  desc: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-start gap-3 rounded-lg border p-3 text-left transition active:scale-[0.99] ${
        danger
          ? "border-rose-200 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
          : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800/60"
      }`}
    >
      <span className="text-lg leading-none">{icon}</span>
      <span className="min-w-0">
        <span
          className={`block text-sm font-semibold ${
            danger
              ? "text-rose-700 dark:text-rose-300"
              : "text-zinc-900 dark:text-zinc-100"
          }`}
        >
          {title}
        </span>
        <span className="block text-xs text-zinc-500">{desc}</span>
      </span>
    </button>
  );
}
