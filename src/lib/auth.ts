import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SESSION_COOKIE, verifySessionToken } from "./session";
import { getUser } from "./users";

// Sessions from before the last password change are void.
const stillValid = cache(async (username: string, issuedAt: number) => {
  const user = await getUser(username);
  if (!user) return false;
  return !user.password_changed_at || issuedAt >= Date.parse(user.password_changed_at);
});

export async function currentUser(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Expiry check reads the clock: keep it at request time.
  await io();
  const session = await verifySessionToken(token);
  if (!session || !(await stillValid(session.username, session.issuedAt))) return null;
  return session.username;
}

export async function requireUser(): Promise<string> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
