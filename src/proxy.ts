import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  shouldRenew,
  verifySessionToken,
} from "@/lib/session";

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);
  if (session) {
    const response = NextResponse.next();
    if (token && shouldRenew(token)) {
      response.cookies.set(SESSION_COOKIE, await createSessionToken(session.username, session.issuedAt), sessionCookieOptions);
    }
    return response;
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  if (request.nextUrl.pathname === "/") {
    const welcome = request.nextUrl.clone();
    welcome.pathname = "/welcome";
    welcome.search = "";
    return NextResponse.redirect(welcome);
  }

  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!(?:welcome|login|register|check-email|verify|forgot|reset)$|_next/static|_next/image|favicon\\.ico|icon\\.svg).*)"],
};
