import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: it sees whether a session cookie exists, not whether
// it's valid. Real authorization is requireUser()/assertOwner() on the server.
// So it never bounces a cookie holder away from sign-in: a stale cookie (session
// expired or deleted, e.g. by a reseed) would loop / → /sign-in → / forever.
// The auth layout does that redirect with a real session check instead.
const PUBLIC_PATHS = ["/sign-in", "/sign-up"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = getSessionCookie(request) !== null;
  const isPublic = PUBLIC_PATHS.includes(pathname);

  if (!hasSession && !isPublic) {
    // Keep where they were going (e.g. a notification's /?dose=…) for after sign-in.
    const url = new URL("/sign-in", request.url);
    const target = pathname + request.nextUrl.search;
    if (target !== "/") url.searchParams.set("next", target);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Skip API routes (they authenticate themselves) and static files.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
