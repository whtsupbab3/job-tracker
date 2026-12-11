import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  shouldRenew,
  verifySessionToken,
} from "@/lib/session";

/** Gate: pages and API routes need a valid session. */
export async function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const username = await verifySessionToken(token);
  if (username) {
    const response = NextResponse.next();
    // Sliding session: extend expiry while in use.
    if (token && shouldRenew(token)) {
      response.cookies.set(SESSION_COOKIE, await createSessionToken(username), sessionCookieOptions);
    }
    return response;
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  const back = request.nextUrl.pathname + request.nextUrl.search;
  if (back !== "/") login.searchParams.set("next", back);
  return NextResponse.redirect(login);
}

export const config = {
  // All but login, sign-up and static assets.
  matcher: ["/((?!login$|register$|_next/static|_next/image|favicon\\.ico).*)"],
};
