"use client";

import { createContext, use, useState, useTransition } from "react";
import { moveToFolder, type FormState } from "@/app/actions";

type Selection = {
  selected: Set<number>;
  toggle: (id: number) => void;
  setMany: (ids: number[], on: boolean) => void;
  clear: () => void;
};

const SelectionContext = createContext<Selection | null>(null);

function useSelection() {
  const ctx = use(SelectionContext);
  if (!ctx) throw new Error("BulkSelect components must sit inside <BulkSelectProvider>");
  return ctx;
}

export function BulkSelectProvider({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const value: Selection = {
    selected,
    toggle: (id) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    setMany: (ids, on) =>
      setSelected((prev) => {
        const next = new Set(prev);
        for (const id of ids) {
          if (on) next.add(id);
          else next.delete(id);
        }
        return next;
      }),
    clear: () => setSelected(new Set()),
  };
  return <SelectionContext value={value}>{children}</SelectionContext>;
}

const box = "relative z-10 size-4 cursor-pointer rounded accent-[var(--accent)]";

export function RowCheckbox({ id, label }: { id: number; label: string }) {
  const { selected, toggle } = useSelection();
  return (
    <input type="checkbox" className={box} checked={selected.has(id)} onChange={() => toggle(id)} aria-label={`Select ${label}`} />
  );
}

export function AllCheckbox({ ids }: { ids: number[] }) {
  const { selected, setMany } = useSelection();
  const on = ids.filter((id) => selected.has(id)).length;
  return (
    <input
      type="checkbox"
      className={box}
      checked={ids.length > 0 && on === ids.length}
      ref={(el) => {
        if (el) el.indeterminate = on > 0 && on < ids.length;
      }}
      onChange={(e) => setMany(ids, e.target.checked)}
      aria-label="Select all shown"
    />
  );
}

/** Floating bar shown while rows are selected. */
export function BulkBar({ folders, currentFolder }: { folders: { id: number; name: string }[]; currentFolder?: number }) {
  const { selected, clear } = useSelection();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>(undefined);

  const move = (folder: number | null | { name: string }) =>
    startTransition(async () => {
      const r = await moveToFolder([...selected], folder);
      setResult(r);
      if (!r?.error) clear();
    });

  if (selected.size === 0)
    return result?.message ? (
      <div role="status" className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-surface shadow-lg">
        {result.message}
        <button type="button" onClick={() => setResult(undefined)} className="ml-3 opacity-70 hover:opacity-100" aria-label="Dismiss">
          ×
        </button>
      </div>
    ) : null;

  return (
    <>
    {/* Room under the table so the bar never covers the last row. */}
    <div className="h-16" aria-hidden />
    <div className="fixed bottom-4 left-1/2 z-30 flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2 pl-4 shadow-lg">
      <span className="text-sm font-medium">{selected.size} selected</span>
      <select
        value=""
        disabled={pending}
        aria-label="Move selected to folder"
        onChange={(e) => {
          const v = e.target.value;
          if (v === "new") {
            const name = window.prompt("New folder name", "Summer 2027")?.trim();
            if (name) move({ name });
          } else if (v === "none") move(null);
          else if (v) move(Number(v));
        }}
        className="field ml-auto h-9 w-auto py-1"
      >
        <option value="">{pending ? "Moving…" : "Move to folder…"}</option>
        {folders
          .filter((f) => f.id !== currentFolder)
          .map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        <option value="new">New folder…</option>
        {folders.length > 0 && <option value="none">Remove from folder</option>}
      </select>
      <button type="button" onClick={clear} className="btn-ghost h-9 py-1">
        Clear
      </button>
      {result?.error && <p className="w-full text-xs text-bad">{result.error}</p>}
    </div>
    </>
  );
}
