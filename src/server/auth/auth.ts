import "server-only";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { nextCookies } from "better-auth/next-js";
import { MongoClient } from "mongodb";
import { getServerEnv } from "@/server/config/env";

function createAuth() {
  const env = getServerEnv();
  if (!env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET must be set for the web app.");
  // A dedicated driver client; it connects lazily on first use.
  const client = new MongoClient(env.MONGODB_URI);

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: mongodbAdapter(client.db()),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 24,
    },
    // Throttles sign-in and sign-up attempts. Stored in MongoDB so the
    // limit holds across server instances.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 3600, max: 10 },
      },
    },
    advanced: {
      useSecureCookies: env.NODE_ENV === "production",
    },
    // Lets Server Actions set auth cookies.
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;

// Created on first use so `next build` does not need runtime secrets, and
// cached on globalThis so dev hot reloads reuse one MongoDB client.
const globalForAuth = globalThis as typeof globalThis & { __vfAuth?: Auth };

export function getAuth(): Auth {
  globalForAuth.__vfAuth ??= createAuth();
  return globalForAuth.__vfAuth;
}
