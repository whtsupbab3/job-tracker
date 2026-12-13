import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext, startSession } from "@/lib/auth";
import { EmailNotVerified, GOOGLE_COOKIE, finishGoogleSignIn, googleConfigured, type GoogleState } from "@/lib/google";
import { authConfigured } from "@/lib/session";
import { GoogleAccountMismatch, signInWithGoogle } from "@/lib/users";

export async function GET(request: NextRequest) {
  const jar = await cookies();
  const raw = jar.get(GOOGLE_COOKIE)?.value;
  jar.delete({ name: GOOGLE_COOKIE, path: "/auth/google" });
  if (!googleConfigured() || !authConfigured()) redirect("/login?error=google-off");

  const params = request.nextUrl.searchParams;
  let saved: GoogleState | undefined;
  try {
    saved = raw ? (JSON.parse(raw) as GoogleState) : undefined;
  } catch {}
  const code = params.get("code");
  if (params.get("error") === "access_denied") redirect("/login");
  if (!saved || !code || params.get("state") !== saved.state) redirect("/login?error=google");

  let username: string;
  try {
    const { sub, email } = await finishGoogleSignIn(code, saved);
    username = await signInWithGoogle(sub, email);
  } catch (err) {
    if (err instanceof EmailNotVerified) redirect("/login?error=google-email");
    if (err instanceof GoogleAccountMismatch) redirect("/login?error=google-other");
    console.error("[google] sign-in failed:", (err as Error).message);
    redirect("/login?error=google");
  }
  await startSession(username);
  redirect(safeNext(saved.next));
}
