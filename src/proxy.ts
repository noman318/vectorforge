import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends visitors without a session cookie to the sign-in page.
 *
 * This is only an optimistic check for a fast redirect; it does not verify
 * the session. Every API route and data read verifies the session itself.
 * API routes are excluded so upload bodies are not buffered here.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  const signIn = new URL("/sign-in", request.url);
  signIn.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ["/convert", "/history", "/settings", "/editor/:path*"],
};
