/**
 * Centralized processing limits.
 *
 * These are initial development limits, not product guarantees. They are
 * shared by client-side validation (for early feedback) and server-side
 * validation (the authoritative check), so they must not import server code.
 */

const MB = 1024 * 1024;

export const UPLOAD_LIMITS = {
  maxFileSizeBytes: 25 * MB,
  maxBatchSize: 10,
  maxWidthPx: 10_000,
  maxHeightPx: 10_000,
} as const;

export const JOB_LIMITS = {
  maxConcurrentJobsPerUser: 2,
  processingTimeoutMs: 120_000,
} as const;

/** Inclusive numeric ranges for conversion options. */
export const OPTION_RANGES = {
  detailLevel: { min: 0, max: 100 },
  colorCount: { min: 2, max: 64 },
  smoothing: { min: 0, max: 100 },
  threshold: { min: 0, max: 255 },
  noiseReduction: { min: 0, max: 100 },
  pathSimplification: { min: 0, max: 100 },
} as const;
