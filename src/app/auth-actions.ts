"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { EMAIL_PATTERN } from "@/lib/constants";
import { appUrl, confirmEmail as confirmEmailMessage, resetEmail, sendEmail } from "@/lib/email";
import {
  MIN_PASSWORD_LENGTH,
  USERNAME_PATTERN,
  burnPasswordCheck,
  hashPassword,
  normalizeUsername,
  verifyPassword,
} from "@/lib/passwords";
import { SESSION_COOKIE, authConfigured, createSessionToken, sessionCookieOptions } from "@/lib/session";
import {
  consumeToken,
  createToken,
  createUser,
  deleteUnverifiedUser,
  emailTakenByOther,
  findUnverifiedByEmail,
  findUserForLogin,
  findVerifiedByEmail,
  getUser,
  lastTokenAt,
  markEmailVerified,
  setPassword,
} from "@/lib/users";

export type AuthState = { error?: string; message?: string; username?: string; email?: string } | undefined;

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;

const limits = new Map<string, { count: number; resetAt: number }>();

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

async function limited(bucket: string, max: number): Promise<string | null> {
  const key = `${bucket}:${await clientIp()}`;
  const now = Date.now();
  const entry = limits.get(key);
  if (!entry || entry.resetAt <= now) {
    limits.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return null;
  }
  entry.count += 1;
  if (entry.count <= max) return null;
  const minutes = Math.ceil((entry.resetAt - now) / 60000);
  return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

async function clearLimit(bucket: string) {
  limits.delete(`${bucket}:${await clientIp()}`);
}

function safeNext(value: FormDataEntryValue | null): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : "/";
}

async function startSession(username: string) {
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(username), sessionCookieOptions);
}

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const NOT_CONFIGURED = "Login is not configured: set the SESSION_SECRET environment variable.";

function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password !== confirm) return "Passwords don't match.";
  return null;
}

async function sendConfirmation(username: string, email: string) {
  const token = await createToken(username, "verify", email, DAY);
  await sendEmail(confirmEmailMessage(email, appUrl(`/verify?token=${token}`)));
}

async function resendIfDue(username: string, email: string) {
  const last = await lastTokenAt(username, "verify");
  if (!last || Date.now() - last > RESEND_AFTER_MS) await sendConfirmation(username, email);
}

export async function login(_prev: AuthState, fd: FormData): Promise<AuthState> {
  if (!authConfigured()) return { error: NOT_CONFIGURED };
  const identifier = normalizeUsername(fd.get("username"));
  const password = String(fd.get("password") ?? "");

  const locked = await limited("login", 10);
  if (locked) return { error: locked, username: identifier };

  const user = identifier ? await findUserForLogin(identifier) : undefined;
  const ok = user ? await verifyPassword(password, user.password_hash) : (await burnPasswordCheck(password), false);
  if (!user || !ok) return { error: "Wrong username, email or password.", username: identifier };

  if (user.email && !user.email_verified_at) {
    try {
      await resendIfDue(user.username, user.email);
    } catch (err) {
      return { error: (err as Error).message, username: identifier };
    }
    return { error: `Confirm your email first. We've sent a link to ${user.email}.`, username: identifier };
  }

  await clearLimit("login");
  await startSession(user.username);
  redirect(safeNext(fd.get("next")));
}

export async function register(_prev: AuthState, fd: FormData): Promise<AuthState> {
  if (!authConfigured()) return { error: NOT_CONFIGURED };
  const username = normalizeUsername(fd.get("username"));
  const email = str(fd, "email").toLowerCase();
  const back = { username, email };

  const locked = await limited("register", 10);
  if (locked) return { error: locked, ...back };

  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: "Enter a valid email address.", ...back };
  if (!USERNAME_PATTERN.test(username)) {
    return { error: "Username must be 3–32 characters: letters, numbers, - or _.", ...back };
  }
  const password = String(fd.get("password") ?? "");
  const problem = passwordProblem(password, String(fd.get("confirm") ?? ""));
  if (problem) return { error: problem, ...back };

  const result = await createUser(username, await hashPassword(password), email);
  if (result === "username-taken") return { error: "That username is taken.", ...back };
  if (result === "email-taken") return { error: "That email already has an account. Try logging in.", ...back };

  try {
    await sendConfirmation(username, email);
  } catch (err) {
    await deleteUnverifiedUser(username);
    return { error: (err as Error).message, ...back };
  }
  redirect(`/check-email?email=${encodeURIComponent(email)}`);
}

export async function resendConfirmation(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const email = str(fd, "email").toLowerCase();
  const locked = await limited("resend", 5);
  if (locked) return { error: locked };
  const user = EMAIL_PATTERN.test(email) ? await findUnverifiedByEmail(email) : undefined;
  if (user) {
    try {
      await resendIfDue(user.username, email);
    } catch (err) {
      return { error: (err as Error).message };
    }
  }
  return { message: "If that address is waiting for confirmation, a new link is on its way." };
}

export async function confirmEmail(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const row = await consumeToken(str(fd, "token"), "verify");
  if (!row?.email) return { error: "This link has expired or was already used." };
  if (!(await markEmailVerified(row.username, row.email))) {
    return { error: "Another account confirmed this email first." };
  }
  await startSession(row.username);
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function requestPasswordReset(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const email = str(fd, "email").toLowerCase();
  const locked = await limited("forgot", 5);
  if (locked) return { error: locked, email };
  if (!EMAIL_PATTERN.test(email)) return { error: "Enter the email on your account.", email };

  const user = await findVerifiedByEmail(email);
  if (user?.email) {
    const token = await createToken(user.username, "reset", user.email, HOUR);
    try {
      await sendEmail(resetEmail(user.email, appUrl(`/reset?token=${token}`)));
    } catch (err) {
      return { error: (err as Error).message, email };
    }
  }
  return { message: "If that email has an account, a reset link is on its way. Check your inbox.", email };
}

export async function resetPassword(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const password = String(fd.get("password") ?? "");
  const problem = passwordProblem(password, String(fd.get("confirm") ?? ""));
  if (problem) return { error: problem };

  const row = await consumeToken(str(fd, "token"), "reset");
  if (!row) return { error: "This link has expired or was already used. Ask for a new one." };
  await setPassword(row.username, await hashPassword(password), new Date());
  await startSession(row.username);
  redirect("/");
}

export async function changeEmail(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const me = await requireUser();
  const email = str(fd, "email").toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: "Enter a valid email address.", email };
  const user = await getUser(me);
  if (user?.email_verified_at && user.email?.toLowerCase() === email) return { message: "That's already your email." };
  if (await emailTakenByOther(email, me)) return { error: "That email belongs to another account.", email };
  const last = await lastTokenAt(me, "verify");
  if (last && Date.now() - last < RESEND_AFTER_MS) return { error: "Wait a minute before asking for another link.", email };
  try {
    await sendConfirmation(me, email);
  } catch (err) {
    return { error: (err as Error).message, email };
  }
  return { message: `Check ${email} for a confirmation link.` };
}

export async function changePassword(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const me = await requireUser();
  const locked = await limited("password", 10);
  if (locked) return { error: locked };
  const user = await getUser(me);
  if (!user || !(await verifyPassword(String(fd.get("current") ?? ""), user.password_hash))) {
    return { error: "Your current password is wrong." };
  }
  const password = String(fd.get("password") ?? "");
  const problem = passwordProblem(password, String(fd.get("confirm") ?? ""));
  if (problem) return { error: problem };
  await setPassword(me, await hashPassword(password), new Date());
  await startSession(me);
  return { message: "Password changed. Other devices have been logged out." };
}
