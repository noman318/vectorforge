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

/**
 * Tracing budget. Images larger than this are downscaled before tracing and
 * the SVG is scaled back to the original dimensions with `viewBox`, so
 * output size is preserved while trace time stays bounded.
 */
export const TRACE_LIMITS = {
  maxPixels: 4_000_000,
  /** Photographs produce far more regions per pixel than flat artwork. */
  photographMaxPixels: 2_000_000,
} as const;

/**
 * How long files and records are kept. Expired conversions are removed by
 * the cleanup service (`npm run cleanup`, and hourly in the worker).
 */
export const RETENTION = {
  conversionTtlMs: 7 * 24 * 60 * 60 * 1000,
  /** Stored files with no database record are deleted after this age. */
  orphanFileGraceMs: 60 * 60 * 1000,
} as const;

/** Limits for vector and document uploads. */
export const DOCUMENT_LIMITS = {
  /** SVG is parsed and sanitised in memory, so it gets a lower cap. */
  maxSvgBytes: 10 * MB,
} as const;

/**
 * Per-user request budgets for the API, as fixed windows. Generous enough
 * for real use; they exist to stop runaway scripts and abuse.
 */
export const RATE_LIMITS = {
  uploads: { max: 120, windowSeconds: 3600 },
  conversions: { max: 120, windowSeconds: 3600 },
  exports: { max: 240, windowSeconds: 3600 },
  figmaImports: { max: 30, windowSeconds: 3600 },
} as const;

/** Limits for `POST /api/v1/exports`. */
export const EXPORT_LIMITS = {
  /** Largest edited SVG accepted for export. */
  maxMarkupBytes: 10 * MB,
  /** Largest PNG edge, in px. Rendering happens in the request. */
  maxPngEdgePx: 4096,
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
