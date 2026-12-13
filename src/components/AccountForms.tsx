"use client";

import { useActionState, useRef } from "react";
import { changeEmail, changePassword, type AuthState } from "@/app/auth-actions";
import { Field, NewPasswordFields, Notice, Submit } from "@/components/LoginForm";

export function EmailForm({ current }: { current: string | null }) {
  const [state, action, pending] = useActionState(changeEmail, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field
        id="email"
        label={current ? "New email" : "Email"}
        type="email"
        autoComplete="email"
        defaultValue={state?.email}
        autoCapitalize="none"
        spellCheck={false}
      />
      <Notice state={state} />
      <Submit pending={pending} idle="Send confirmation link" busy="Sending…" />
    </form>
  );
}

export function PasswordForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: AuthState, fd: FormData) => {
    const result = await changePassword(prev, fd);
    if (result?.message) ref.current?.reset();
    return result;
  }, undefined);
  return (
    <form ref={ref} action={action} className="space-y-4">
      <Field id="current" label="Current password" type="password" autoComplete="current-password" />
      <NewPasswordFields />
      <Notice state={state} />
      <Submit pending={pending} idle="Change password" busy="Saving…" />
    </form>
  );
}
