"use client";

import { useMemo, useState } from "react";
import { useDraft } from "@/lib/store";
import { parseCsv, type ParsedCsv } from "@/lib/csv";
import {
  buildRows,
  countMatches,
  FIELD_LABELS,
  guessMapping,
  type FieldKey,
} from "@/lib/sheet";

// Order fields are presented in the mapping grid.
const FIELD_ORDER: FieldKey[] = [
  "name",
  "position",
  "team",
  "bye",
  "tier",
  "value",
  "adp",
  "ecr",
  "floor",
  "avg",
  "ceiling",
  "injuryRisk",
  "rookie",
];

const selectCls =
  "w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950";

export default function ImportSheet({ onClose }: { onClose: () => void }) {
  const { players, sheet, sheetMatched, importSheet, clearSheet } = useDraft();

  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState<Partial<Record<FieldKey, string>>>({});
  const [parseError, setParseError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const p = parseCsv(text);
      if (p.headers.length === 0 || p.rows.length === 0) {
        setParseError("That file didn't contain any rows.");
        return;
      }
      setParsed(p);
      setFileName(file.name);
      setMapping(guessMapping(p.headers));
      setParseError(null);
    } catch {
      setParseError("Couldn't read that file. Is it a .csv?");
    }
  }

  const preview = useMemo(() => {
    if (!parsed || !mapping.name) return null;
    const rows = buildRows(parsed, mapping);
    return { rows, matched: countMatches(rows, players) };
  }, [parsed, mapping, players]);

  function setField(field: FieldKey, header: string) {
    setMapping((prev) => ({ ...prev, [field]: header || undefined }));
  }

  function save() {
    if (!parsed || !preview) return;
    importSheet({
      fileName,
      importedAt: Date.now(),
      mapping,
      rows: preview.rows,
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 p-4 dark:border-zinc-800">
          <h2 className="text-base font-semibold text-zinc-800 dark:text-zinc-100">
            Import cheat sheet (CSV)
          </h2>
          <button
            onClick={onClose}
            className="rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {sheet && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-800">
              <span className="text-zinc-600 dark:text-zinc-300">
                Current: <span className="font-medium">{sheet.fileName}</span> —{" "}
                {sheetMatched} players matched
              </span>
              {/* Clearing an imported sheet falls back to the bundled one, so
                  the board is never left with no values at all. */}
              {!sheet.bundled && (
                <button
                  onClick={() => {
                    clearSheet();
                    onClose();
                  }}
                  className="shrink-0 rounded-md bg-rose-100 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300"
                >
                  Revert to ADSO
                </button>
              )}
            </div>
          )}

          <p className="mb-3 text-sm text-zinc-500">
            The board ships with the ADSO sheet already applied. To use your own
            instead, export it as CSV (in Google Sheets:{" "}
            <span className="font-medium">File → Download → CSV</span>) and
            choose it here. Players match by name; only the columns you map are
            used.
          </p>

          <label className="inline-block cursor-pointer rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200">
            Choose CSV…
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={onFile}
              className="hidden"
            />
          </label>
          {fileName && (
            <span className="ml-2 text-sm text-zinc-500">{fileName}</span>
          )}
          {parseError && (
            <p className="mt-2 text-sm text-rose-500">{parseError}</p>
          )}

          {parsed && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">
                Map columns ({parsed.headers.length} found,{" "}
                {parsed.rows.length} rows)
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {FIELD_ORDER.map((field) => (
                  <label key={field} className="flex flex-col gap-1">
                    <span className="text-xs text-zinc-500">
                      {FIELD_LABELS[field]}
                      {field === "name" && (
                        <span className="text-rose-500"> *</span>
                      )}
                    </span>
                    <select
                      className={selectCls}
                      value={mapping[field] ?? ""}
                      onChange={(e) => setField(field, e.target.value)}
                    >
                      <option value="">— none —</option>
                      {parsed.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              {preview && (
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">
                  Matches <span className="font-semibold">{preview.matched}</span>{" "}
                  of {players.length} players on the board.
                  {preview.matched === 0 &&
                    " — check the Player name column mapping."}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 p-4 dark:border-zinc-800">
          <button
            onClick={onClose}
            className="rounded-md bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={!parsed || !mapping.name}
            className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            Use this sheet
          </button>
        </div>
      </div>
    </div>
  );
}
