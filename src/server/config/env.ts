import "server-only";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  MONGODB_URI: z.url(),
  REDIS_URL: z.url(),
  /** Where uploads and outputs are stored: local disk (development) or S3. */
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  S3_BUCKET: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).default("us-east-1"),
  /** For S3-compatible services such as Cloudflare R2 or MinIO. */
  S3_ENDPOINT: z.url().optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("false"),
  /**
   * Local directory for private files (local driver) and job workspaces
   * (always). Must not be publicly served.
   */
  STORAGE_ROOT: z.string().min(1).default("./storage"),
  /** Inkscape executable used for PDF, EPS and AI import (worker only). */
  INKSCAPE_PATH: z.string().min(1).default("inkscape"),
  /**
   * Secret for signing sessions (Better Auth). At least 32 random
   * characters. Required by the web app; the worker does not use it.
   */
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  /** Public origin of the app, e.g. https://vectorforge.example. */
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
  /**
   * Base64-encoded 32-byte key for encrypting stored secrets (Figma
   * tokens). The Figma integration is disabled without it.
   */
  SECRETS_ENCRYPTION_KEY: z
    .string()
    .refine((value) => Buffer.from(value, "base64").length === 32, "must be 32 bytes, base64-encoded")
    .optional(),
  /** Figma REST API origin; overridable for tests. */
  FIGMA_API_BASE: z.url().default("https://api.figma.com"),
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

  // Container tooling often passes unset variables as empty strings; treat
  // them as unset so optional settings fall back to their defaults.
  const defined = Object.fromEntries(
    Object.entries(process.env).filter(([, value]) => value !== undefined && value !== ""),
  );
  const result = envSchema.safeParse(defined);
  if (!result.success) {
    throw new Error(
      `Invalid server environment variables:\n${z.prettifyError(result.error)}`,
    );
  }

  cached = result.data;
  return cached;
}
