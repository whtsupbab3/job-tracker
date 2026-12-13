import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/auth";
import { GOOGLE_COOKIE, googleConfigured, startGoogleSignIn } from "@/lib/google";

export async function GET(request: NextRequest) {
  const jar = await cookies();
  if (!googleConfigured()) redirect("/login?error=google-off");
  const { url, cookie } = startGoogleSignIn(safeNext(request.nextUrl.searchParams.get("next")));
  jar.set(GOOGLE_COOKIE, JSON.stringify(cookie), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/auth/google",
    maxAge: 10 * 60,
  });
  redirect(url);
}
