import { getAuth } from "@/server/auth/auth";

/** Better Auth endpoints: sign-up, sign-in, sign-out, session. */
export const GET = (request: Request) => getAuth().handler(request);
export const POST = (request: Request) => getAuth().handler(request);
