"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { createFolder, deleteFolder, renameFolder, type FormState } from "@/app/actions";

function FolderNameForm({
  action,
  defaultValue = "",
  submitLabel,
  onCancel,
  state,
  pending,
}: {
  action: (fd: FormData) => void;
  defaultValue?: string;
  submitLabel: string;
  onCancel: () => void;
  state: FormState;
  pending: boolean;
}) {
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input
        name="name"
        defaultValue={defaultValue}
        placeholder="e.g. Summer 2027"
        aria-label="Folder name"
        maxLength={60}
        required
        autoFocus
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        className="field h-8 w-48 py-1"
      />
      <button className="btn-primary h-8 py-1" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
      <button type="button" onClick={onCancel} className="btn-ghost h-8 py-1">
        Cancel
      </button>
      {state?.error && <span className="text-xs text-bad">{state.error}</span>}
    </form>
  );
}

/** "+ New folder" tab that turns into a name field. */
export function NewFolderButton() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createFolder, undefined);

  if (open) return <FolderNameForm action={action} submitLabel="Create" onCancel={() => setOpen(false)} state={state} pending={pending} />;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
    >
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
        <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
      New folder
    </button>
  );
}

/** Rename / delete for the open folder. */
export function FolderMenu({ id, name, count }: { id: number; name: string; count: number }) {
  const [renaming, setRenaming] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await renameFolder(id, prev, fd);
    if (result?.message) setRenaming(false);
    return result;
  }, undefined);
  const [deleting, startDelete] = useTransition();
  const [menuOpen, setMenuOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  if (renaming)
    return (
      <FolderNameForm
        action={action}
        defaultValue={name}
        submitLabel="Rename"
        onCancel={() => setRenaming(false)}
        state={state}
        pending={pending}
      />
    );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((o) => !o)}
        aria-label="Folder options"
        aria-expanded={menuOpen}
        className="grid size-8 place-items-center rounded-md text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
      >
        <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
          <g fill="currentColor">
            <circle cx="3.5" cy="8" r="1.25" />
            <circle cx="8" cy="8" r="1.25" />
            <circle cx="12.5" cy="8" r="1.25" />
          </g>
        </svg>
      </button>
      {menuOpen && (
        <div className="card absolute top-9 left-0 z-30 w-44 p-1 shadow-lg">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setRenaming(true);
            }}
            className="block w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-surface-2"
          >
            Rename folder
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              setMenuOpen(false);
              const keep = count ? ` Its ${count} application${count === 1 ? "" : "s"} will stay, just without a folder.` : "";
              if (window.confirm(`Delete the folder "${name}"?${keep}`)) startDelete(() => deleteFolder(id));
            }}
            className="block w-full rounded-md px-3 py-1.5 text-left text-sm text-bad hover:bg-bad/10"
          >
            {deleting ? "Deleting…" : "Delete folder"}
          </button>
        </div>
      )}
    </div>
  );
}
