"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, register } from "@/app/auth-actions";
import { MIN_PASSWORD_LENGTH } from "@/lib/constants";

function ErrorBox({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">
      {message}
    </p>
  );
}

function UsernameField({ defaultValue, isNew }: { defaultValue?: string; isNew?: boolean }) {
  return (
    <div>
      <label className="label" htmlFor="username">
        Username
      </label>
      <input
        id="username"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        autoFocus
        defaultValue={defaultValue}
        pattern={isNew ? "[A-Za-z0-9_\\-]{3,32}" : undefined}
        title={isNew ? "3–32 characters: letters, numbers, - or _" : undefined}
        className="field"
      />
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="next" value={next} />
      <UsernameField defaultValue={state?.username} />
      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="field" />
      </div>
      <ErrorBox message={state?.error} />
      <button className="btn-block w-full" disabled={pending}>
        {pending ? "Checking…" : "Log in"}
        <span aria-hidden>→</span>
      </button>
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
      <UsernameField defaultValue={state?.username} isNew />
      <div>
        <label className="label" htmlFor="password">
          Password (at least {MIN_PASSWORD_LENGTH} characters)
        </label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required className="field" />
      </div>
      <div>
        <label className="label" htmlFor="confirm">
          Confirm password
        </label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required className="field" />
      </div>
      <ErrorBox message={state?.error} />
      <button className="btn-block w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
        <span aria-hidden>→</span>
      </button>
      <p className="text-sm text-ink-2">
        Already have an account?{" "}
        <Link href="/login" className="text-link hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
