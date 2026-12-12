import "server-only";
import { Redis } from "ioredis";
import { RATE_LIMITS } from "@/lib/config/limits";
import { getServerEnv } from "@/server/config/env";
import { apiError } from "@/server/http/api-response";

export type RateLimitName = keyof typeof RATE_LIMITS;

// One shared connection, cached on globalThis for dev hot reloads.
const globalForRedis = globalThis as typeof globalThis & { __vfRateLimitRedis?: Redis };

function redis(): Redis {
  globalForRedis.__vfRateLimitRedis ??= new Redis(getServerEnv().REDIS_URL, {
    // Commands issued while the first connection is being made are queued,
    // but every command gives up quickly so a down Redis cannot hang a
    // request.
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    commandTimeout: 1_000,
  });
  return globalForRedis.__vfRateLimitRedis;
}

/**
 * Counts one request against a user's budget. Returns a 429 response when
 * the budget for the current window is spent, otherwise null.
 *
 * Fixed windows in Redis (INCR + EXPIRE). If Redis is unavailable the
 * request is allowed and the failure logged: losing rate limiting briefly
 * is better than refusing every upload, and the job queue needs Redis anyway.
 */
export async function enforceRateLimit(name: RateLimitName, userId: string): Promise<Response | null> {
  const { max, windowSeconds } = RATE_LIMITS[name];
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const key = `vf:rl:${name}:${userId}:${window}`;

  let count: number;
  try {
    const [[, value]] = (await redis().multi().incr(key).expire(key, windowSeconds).exec()) as [
      [Error | null, number],
    ];
    count = value;
  } catch (error) {
    console.error(`Rate limiter unavailable for ${name}`, error);
    return null;
  }

  if (count <= max) return null;
  const retryAfter = (window + 1) * windowSeconds - Math.floor(Date.now() / 1000);
  const response = apiError(429, "RATE_LIMITED", "Too many requests. Try again later.");
  response.headers.set("Retry-After", String(Math.max(1, retryAfter)));
  return response;
}
