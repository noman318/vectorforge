import "server-only";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  MONGODB_URI: z.url(),
  REDIS_URL: z.url(),
  /** Root directory for private file storage. Must not be publicly served. */
  STORAGE_ROOT: z.string().min(1).default("./storage"),
  /** Inkscape executable used for PDF, EPS and AI import (worker only). */
  INKSCAPE_PATH: z.string().min(1).default("inkscape"),
  /** Ghostscript executable used to turn EPS into PDF before import (worker only). */
  GHOSTSCRIPT_PATH: z.string().min(1).default("gs"),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | undefined;

/**
 * Returns validated server environment variables.
 *
 * Parsed lazily so that `next build` does not require runtime secrets; the
 * first server code path that needs them fails fast with a readable message.
 */
export function getServerEnv(): ServerEnv {
  if (cached) return cached;

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(
      `Invalid server environment variables:\n${z.prettifyError(result.error)}`,
    );
  }

  cached = result.data;
  return cached;
}
