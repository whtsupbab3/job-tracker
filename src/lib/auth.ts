import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "./session";

/** The logged-in username, or null. */
export async function currentUser(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Expiry check reads the clock: keep it at request time.
  await io();
  return verifySessionToken(token);
}

/** The logged-in username, or redirect to /login. db.ts scopes every query with it. */
export async function requireUser(): Promise<string> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
