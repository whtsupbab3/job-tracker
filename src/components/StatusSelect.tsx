"use client";

import { useOptimistic, useTransition } from "react";
import { changeStatus } from "@/app/actions";
import { STATUSES, STATUS_TONE, type Status } from "@/lib/constants";
import { TONE_DOT } from "./StatusBadge";

/** Inline status picker. */
export function StatusSelect({ id, status }: { id: number; status: Status }) {
  const [optimistic, setOptimistic] = useOptimistic(status);
  const [pending, startTransition] = useTransition();

  return (
    <label className={`relative inline-flex items-center ${pending ? "opacity-60" : ""}`}>
      <span className="sr-only">Status</span>
      <span
        className={`pointer-events-none absolute left-2.5 size-2 rounded-full ${TONE_DOT[STATUS_TONE[optimistic]]}`}
        aria-hidden
      />
      <select
        value={optimistic}
        onChange={(e) => {
          const next = e.target.value as Status;
          startTransition(async () => {
            setOptimistic(next);
            await changeStatus(id, next);
          });
        }}
        className="cursor-pointer appearance-none rounded-full border border-line bg-surface py-0.5 pr-6 pl-6 text-xs font-medium text-ink hover:bg-surface-2 focus:border-accent focus:outline-none"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <svg className="pointer-events-none absolute right-2 size-3 text-ink-2" viewBox="0 0 12 12" aria-hidden>
        <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </label>
  );
}
