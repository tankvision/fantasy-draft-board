"use client";

import { useState } from "react";
import type { MobileTab, View } from "@/lib/store";
import { DraftProvider, useDraft } from "@/lib/store";
import { SCORING_LABELS } from "@/lib/types";
import DraftControls from "@/components/DraftControls";
import SettingsPanel from "@/components/SettingsPanel";
import BigBoard from "@/components/BigBoard";
import MyTeam from "@/components/MyTeam";
import DraftGrid from "@/components/DraftGrid";
import Queue from "@/components/Queue";
import TargetCallout from "@/components/TargetCallout";
import RunAlert from "@/components/RunAlert";
import KeyboardHelp from "@/components/KeyboardHelp";
import PositionalValue from "@/components/PositionalValue";
import PlayerPeek from "@/components/PlayerPeek";
import PlayerSearch from "@/components/PlayerSearch";

const MOBILE_TABS: { id: MobileTab; label: string; icon: string }[] = [
  { id: "board", label: "Board", icon: "📋" },
  { id: "grid", label: "Grid", icon: "🗂️" },
  { id: "value", label: "Value", icon: "📊" },
  { id: "target", label: "Target", icon: "🎯" },
  { id: "queue", label: "Queue", icon: "⭐" },
  { id: "team", label: "My Team", icon: "🏈" },
];

// Bottom tab bar shown only below `lg` (portrait iPad / narrow). It swaps the
// single visible panel; on `lg`+ this is hidden and the persistent sidebar is
// used instead.
function MobileTabBar({
  active,
  onSelect,
}: {
  active: MobileTab;
  onSelect: (t: MobileTab) => void;
}) {
  return (
    <nav className="safe-bottom flex shrink-0 gap-1 border-t border-zinc-200 bg-white p-1 lg:hidden dark:border-zinc-800 dark:bg-zinc-900">
      {MOBILE_TABS.map((t) => (
        <button
          key={t.id}
          onClick={() => onSelect(t.id)}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-[11px] font-medium transition active:scale-95 ${
            active === t.id
              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
              : "text-zinc-500 active:bg-zinc-100 dark:active:bg-zinc-800"
          }`}
        >
          <span className="text-base leading-none">{t.icon}</span>
          {t.label}
        </button>
      ))}
    </nav>
  );
}

function Board() {
  // `view` / `mobileTab` live in the store because search steers them when it
  // jumps to a pick (see `locatePick`).
  const { hydrated, settings, view, setView, mobileTab, setMobileTab } =
    useDraft();
  const [showSettings, setShowSettings] = useState(true);

  if (!hydrated) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        Loading draft board…
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          🏈 Draft Board
        </h1>
        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-500 dark:bg-zinc-800">
          {settings.teams}-team · {SCORING_LABELS[settings.format]} ·{" "}
          {settings.year}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {/* Board/Grid toggle — on narrow the bottom tab bar handles this. */}
          <div className="hidden overflow-hidden rounded-md border border-zinc-300 lg:flex dark:border-zinc-700">
            <button
              onClick={() => setView("board")}
              className={`px-3 py-1.5 text-sm font-medium transition ${
                view === "board"
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "bg-white text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              Board
            </button>
            <button
              onClick={() => setView("grid")}
              className={`px-3 py-1.5 text-sm font-medium transition ${
                view === "grid"
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "bg-white text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              Draft Grid
            </button>
            <button
              onClick={() => setView("value")}
              className={`px-3 py-1.5 text-sm font-medium transition ${
                view === "value"
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "bg-white text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              Pos Value
            </button>
          </div>
          <button
            onClick={() => setShowSettings((s) => !s)}
            className="rounded-md bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            {showSettings ? "Hide" : "Settings"}
          </button>
          <PlayerSearch />
          <KeyboardHelp />
        </div>
      </header>

      {/* Controls */}
      <DraftControls />
      <RunAlert />

      {/* Settings */}
      {showSettings && <SettingsPanel />}

      {/* Main. On lg+ the Board/Grid `view` drives the left column and the
          sidebar is always visible. Below lg only one panel shows at a time,
          chosen by the bottom tab bar. Each panel renders once; visibility is
          CSS-toggled per breakpoint so BigBoard's keyboard listener stays
          single. TargetCallout/Queue/MyTeam appear both inline (narrow) and in
          the sidebar (wide) — they hold no global side effects, so mounting
          twice is safe. */}
      <div className="flex min-h-0 flex-1 gap-3">
        {/* BigBoard: narrow when tab=board, wide when view=board */}
        <div
          className={`min-h-0 flex-1 flex-col ${
            mobileTab === "board" ? "flex" : "hidden"
          } ${view === "board" ? "lg:flex" : "lg:hidden"}`}
        >
          <BigBoard />
        </div>

        {/* DraftGrid: narrow when tab=grid, wide when view=grid */}
        <div
          className={`min-h-0 flex-1 flex-col overflow-auto ${
            mobileTab === "grid" ? "flex" : "hidden"
          } ${view === "grid" ? "lg:flex" : "lg:hidden"}`}
        >
          <DraftGrid />
        </div>

        {/* PositionalValue: narrow when tab=value, wide when view=value */}
        <div
          className={`min-h-0 flex-1 flex-col ${
            mobileTab === "value" ? "flex" : "hidden"
          } ${view === "value" ? "lg:flex" : "lg:hidden"}`}
        >
          <PositionalValue />
        </div>

        {/* Narrow-only sidebar panels (each its own tab); hidden on lg. */}
        <div
          className={`min-h-0 flex-1 overflow-y-auto lg:hidden ${
            mobileTab === "target" ? "block" : "hidden"
          }`}
        >
          <TargetCallout />
        </div>
        <div
          className={`min-h-0 flex-1 overflow-y-auto lg:hidden ${
            mobileTab === "queue" ? "block" : "hidden"
          }`}
        >
          <Queue />
        </div>
        <div
          className={`min-h-0 flex-1 overflow-y-auto lg:hidden ${
            mobileTab === "team" ? "block" : "hidden"
          }`}
        >
          <MyTeam />
        </div>

        {/* Persistent sidebar (lg+ only). */}
        <div className="hidden w-80 shrink-0 flex-col gap-3 overflow-y-auto lg:flex">
          <TargetCallout />
          <Queue />
          <MyTeam />
        </div>
      </div>

      <MobileTabBar active={mobileTab} onSelect={setMobileTab} />

      <PlayerPeek />
    </div>
  );
}

export default function Home() {
  return (
    <DraftProvider>
      <Board />
    </DraftProvider>
  );
}
