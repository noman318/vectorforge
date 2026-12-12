import "server-only";
import { headers } from "next/headers";
import { getAuth } from "@/server/auth/auth";
import { apiError } from "@/server/http/api-response";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

async function userFromHeaders(requestHeaders: Headers): Promise<SessionUser | null> {
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { id, email, name } = session.user;
  return { id, email, name };
}

/**
 * Current user for Server Components and Server Actions, or null.
 * Reads request headers, so callers must sit inside `<Suspense>` under
 * Cache Components.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  return userFromHeaders(await headers());
}

/**
 * Authenticates a Route Handler request. Returns the user, or a ready 401
 * response to return as is:
 *
 *   const auth = await authenticate(request);
 *   if (auth instanceof Response) return auth;
 */
export async function authenticate(request: Request): Promise<SessionUser | Response> {
  const user = await userFromHeaders(request.headers);
  return user ?? apiError(401, "UNAUTHENTICATED", "Sign in to continue.");
}
