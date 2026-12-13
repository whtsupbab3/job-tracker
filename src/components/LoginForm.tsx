"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  confirmEmail,
  login,
  register,
  requestPasswordReset,
  resendConfirmation,
  resetPassword,
  type AuthState,
} from "@/app/auth-actions";
import { MIN_PASSWORD_LENGTH } from "@/lib/constants";

export function Notice({ state }: { state: AuthState }) {
  if (state?.error)
    return (
      <p role="alert" className="rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">
        {state.error}
      </p>
    );
  if (state?.message)
    return (
      <p role="status" className="rounded-md border border-good/30 bg-good/10 px-3 py-2 text-sm text-good-ink">
        {state.message}
      </p>
    );
  return null;
}

export function Field({
  id,
  label,
  extra,
  ...input
}: { id: string; label: string; extra?: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label className="label" htmlFor={id}>
          {label}
        </label>
        {extra}
      </div>
      <input id={id} name={id} required className="field" {...input} />
    </div>
  );
}

export function Submit({ pending, idle, busy, className = "btn-block w-full" }: { pending: boolean; idle: string; busy: string; className?: string }) {
  return (
    <button className={className} disabled={pending}>
      {pending ? busy : idle}
      <span aria-hidden>→</span>
    </button>
  );
}

export function NewPasswordFields() {
  return (
    <>
      <Field
        id="password"
        label={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`}
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
      />
      <Field id="confirm" label="Confirm new password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} />
    </>
  );
}

const noAutoFix = { autoCapitalize: "none", spellCheck: false } as const;

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field id="username" label="Username or email" autoComplete="username" autoFocus defaultValue={state?.username} {...noAutoFix} />
      <Field
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        extra={
          <Link href="/forgot" className="text-xs text-link hover:underline">
            Forgot password?
          </Link>
        }
      />
      <Notice state={state} />
      <Submit pending={pending} idle="Log in" busy="Checking…" />
      <p className="text-sm text-ink-2">
        No account?{" "}
        <Link href="/register" className="text-link hover:underline">
          Sign up
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <Field id="email" label="Email" type="email" autoComplete="email" autoFocus defaultValue={state?.email} {...noAutoFix} />
      <Field
        id="username"
        label="Username"
        autoComplete="username"
        defaultValue={state?.username}
        pattern="[A-Za-z0-9_\-]{3,32}"
        title="3–32 characters: letters, numbers, - or _"
        {...noAutoFix}
      />
      <Field
        id="password"
        label={`Password (at least ${MIN_PASSWORD_LENGTH} characters)`}
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
      />
      <Field id="confirm" label="Confirm password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} />
      <Notice state={state} />
      <Submit pending={pending} idle="Create account" busy="Creating account…" />
      <p className="text-sm text-ink-2">
        Already have an account?{" "}
        <Link href="/login" className="text-link hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

export function ResendForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(resendConfirmation, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="email" value={email} />
      <Notice state={state} />
      <p className="text-sm text-ink-2">
        Nothing yet? Check spam, or{" "}
        <button className="text-link hover:underline" disabled={pending}>
          {pending ? "sending…" : "send it again"}
        </button>
        .
      </p>
    </form>
  );
}

export function ConfirmForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(confirmEmail, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <Notice state={state} />
      <Submit pending={pending} idle="Confirm my email" busy="Confirming…" />
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <Field id="email" label="Email" type="email" autoComplete="email" autoFocus defaultValue={state?.email} {...noAutoFix} />
      <Notice state={state} />
      <Submit pending={pending} idle="Send reset link" busy="Sending…" />
      <p className="text-sm text-ink-2">
        Remembered it?{" "}
        <Link href="/login" className="text-link hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <NewPasswordFields />
      <Notice state={state} />
      <Submit pending={pending} idle="Save new password" busy="Saving…" />
    </form>
  );
}
