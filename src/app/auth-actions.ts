"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createUser, findPasswordHash } from "@/lib/db";
import {
  MIN_PASSWORD_LENGTH,
  USERNAME_PATTERN,
  burnPasswordCheck,
  hashPassword,
  normalizeUsername,
  verifyPassword,
} from "@/lib/passwords";
import { SESSION_COOKIE, authConfigured, createSessionToken, sessionCookieOptions } from "@/lib/session";

export type AuthState = { error?: string; username?: string } | undefined;

// Failed attempts per IP (in memory; single instance).
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; resetAt: number }>();

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

function lockedOut(ip: string): string | null {
  const entry = failures.get(ip);
  const now = Date.now();
  if (!entry || entry.resetAt <= now || entry.count < MAX_FAILURES) return null;
  const minutes = Math.ceil((entry.resetAt - now) / 60000);
  return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

function recordFailure(ip: string) {
  const now = Date.now();
  const entry = failures.get(ip);
  const current = entry && entry.resetAt > now ? entry : { count: 0, resetAt: now + WINDOW_MS };
  current.count += 1;
  failures.set(ip, current);
}

/** Same-site paths only (no open redirect). */
function safeNext(value: FormDataEntryValue | null): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : "/";
}

async function startSession(username: string) {
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(username), sessionCookieOptions);
}

const NOT_CONFIGURED = "Login is not configured: set the SESSION_SECRET environment variable.";

export async function login(_prev: AuthState, fd: FormData): Promise<AuthState> {
  if (!authConfigured()) return { error: NOT_CONFIGURED };
  const username = normalizeUsername(fd.get("username"));
  const password = String(fd.get("password") ?? "");

  const ip = await clientIp();
  const locked = lockedOut(ip);
  if (locked) return { error: locked, username };

  const hash = await findPasswordHash(username);
  const ok = hash ? await verifyPassword(password, hash) : (await burnPasswordCheck(password), false);
  if (!ok) {
    recordFailure(ip);
    return { error: "Wrong username or password.", username };
  }

  failures.delete(ip);
  await startSession(username);
  redirect(safeNext(fd.get("next")));
}

export async function register(_prev: AuthState, fd: FormData): Promise<AuthState> {
  if (!authConfigured()) return { error: NOT_CONFIGURED };
  const username = normalizeUsername(fd.get("username"));
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");

  const ip = await clientIp();
  const locked = lockedOut(ip);
  if (locked) return { error: locked, username };

  if (!USERNAME_PATTERN.test(username)) {
    return { error: "Username must be 3–32 characters: letters, numbers, - or _.", username };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, username };
  }
  if (password !== confirm) return { error: "Passwords don't match.", username };

  if (!(await createUser(username, await hashPassword(password)))) {
    return { error: "That username is taken.", username };
  }
  await startSession(username);
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
