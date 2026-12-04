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
  /** Enforced per user once authentication exists (Phase 8). */
  maxConcurrentJobsPerUser: 2,
  /** Jobs processed at once by one worker process. */
  workerConcurrency: 2,
  processingTimeoutMs: 120_000,
  /** Total attempts for a job that fails with a transient error. */
  maxAttempts: 3,
  /** First retry delay; later retries back off exponentially. */
  retryBackoffMs: 5_000,
  /** How often the worker checks whether a running job was cancelled. */
  cancellationPollMs: 1_000,
  /** How often the UI refreshes the status of active jobs. */
  statusPollMs: 1_500,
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
