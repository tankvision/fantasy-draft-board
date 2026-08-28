"use client";

import { useEffect, useRef, useState } from "react";
import { useDraft } from "@/lib/store";
import PlayerSearchList, { useSearchHits } from "@/components/PlayerSearchList";

// Find-anyone search, reachable from every view with `/`.
//
// The board's own search box only ever filtered the *available* list, and it
// ANDed with the position chips — so a player who was already taken, or simply
// filtered out, came back as "No players match." That is a bad answer during a
// live draft: it looks identical to "this player doesn't exist", and it hides
// the one thing you need to see, which is that you already recorded them.
//
// This searches the whole pool. Available players draft to the pick on the
// clock; drafted ones jump the grid to their cell with the editor open, which
// is how you get from "wait, where is he?" to fixing the pick that took him.

export default function PlayerSearch() {
  const { draftPlayer, locatePick, currentPick, settings } = useDraft();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const hits = useSearchHits(query);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing =
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT");
      if (e.key === "/" && !typing) {
        e.preventDefault();
        setQuery("");
        setOpen(true);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Focus once the field actually exists.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  return (
    <>
      <button
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
        title="Find any player, drafted or not  ( / )"
        className={`min-h-[36px] rounded-md px-2.5 py-1.5 text-sm font-medium transition active:scale-95 ${
          open
            ? "bg-zinc-300 dark:bg-zinc-700"
            : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        }`}
      >
        🔍
      </button>
      {open && (
      <div
        className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-3 pt-[8vh]"
        onClick={() => setOpen(false)}
      >
        <div
          className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="Find a player"
        >
          <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find any player — drafted or not…"
              className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950"
            />
            <p className="mt-1.5 text-xs text-zinc-400">
              Available players draft to pick {currentPick}. Already-drafted
              players jump to their spot on the grid.
            </p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <PlayerSearchList
              hits={hits}
              emptyLabel={
                query.trim()
                  ? "No players match."
                  : `Type a name — all ${settings.teams} teams' picks are searchable.`
              }
              onSelect={({ player, pick }) => {
                setOpen(false);
                if (pick) locatePick(pick.pickNumber);
                else draftPlayer(player.id);
              }}
            />
          </div>
        </div>
      </div>
      )}
    </>
  );
}
