"use client";

import { useTransition } from "react";

/** Confirms before running a destructive action. */
export function ConfirmButton({
  action,
  confirm,
  children,
  className = "btn-danger",
}: {
  action: () => Promise<void>;
  confirm: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={className}
      onClick={() => {
        if (window.confirm(confirm)) startTransition(() => action());
      }}
    >
      {pending ? "Working…" : children}
    </button>
  );
}
