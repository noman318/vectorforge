/**
 * Shared conversion domain types.
 *
 * This is the single source of truth for conversion modes, statuses and
 * option shapes. Features, server code and workers import from here instead
 * of redeclaring string unions.
 */

export const CONVERSION_MODES = [
  "bw",
  "color",
  "logo",
  "illustration",
  "sketch",
  "photograph",
] as const;

export type ConversionMode = (typeof CONVERSION_MODES)[number];

/** Modes traced as black-and-white line art rather than colour regions. */
export const MONOCHROME_MODES = ["bw", "sketch"] as const satisfies readonly ConversionMode[];

export function isMonochromeMode(mode: ConversionMode): boolean {
  return (MONOCHROME_MODES as readonly ConversionMode[]).includes(mode);
}

export const CONVERSION_STATUSES = [
  "UPLOADED",
  "QUEUED",
  "PROCESSING",
  "OPTIMIZING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;

export type ConversionStatus = (typeof CONVERSION_STATUSES)[number];

/** Statuses after which a job will never change again. */
export const TERMINAL_CONVERSION_STATUSES = [
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const satisfies readonly ConversionStatus[];

export function isTerminalStatus(status: ConversionStatus): boolean {
  return (TERMINAL_CONVERSION_STATUSES as readonly ConversionStatus[]).includes(
    status,
  );
}

/** Raster formats accepted for vectorization in the MVP. */
export const RASTER_INPUT_FORMATS = ["png", "jpeg", "webp", "bmp"] as const;

export type RasterInputFormat = (typeof RASTER_INPUT_FORMATS)[number];

/** Vector and document formats imported without tracing. */
export const DOCUMENT_INPUT_FORMATS = ["svg", "pdf", "eps", "ai"] as const;

export type DocumentInputFormat = (typeof DOCUMENT_INPUT_FORMATS)[number];

export const INPUT_FORMATS = [...RASTER_INPUT_FORMATS, ...DOCUMENT_INPUT_FORMATS] as const;

export type InputFormat = (typeof INPUT_FORMATS)[number];

export function isDocumentFormat(format: string): format is DocumentInputFormat {
  return (DOCUMENT_INPUT_FORMATS as readonly string[]).includes(format);
}

export interface ConversionOptions {
  mode: ConversionMode;
  /** 0–100. Higher keeps more small features. */
  detailLevel: number;
  /** Number of palette colours used by colour engines. */
  colorCount: number;
  /** 0–100. Higher produces smoother curves. */
  smoothing: number;
  /** 0–255 luminance cut-off for monochrome tracing. */
  threshold?: number;
  /** 0–100. Strength of denoising applied before tracing. */
  noiseReduction?: number;
  /** 0–100. Strength of path simplification after tracing. */
  pathSimplification?: number;
  removeBackground: boolean;
}

export interface ConversionResult {
  outputPath: string;
  format: "svg";
  width: number;
  height: number;
  processingTimeMs: number;
}

export interface ConversionError {
  code: string;
  message: string;
}

/**
 * Error codes returned when an upload is rejected. Shared by the API and the
 * upload UI so both sides agree on the meaning of each failure.
 */
export const UPLOAD_ERROR_CODES = [
  "FILE_MISSING",
  "FILE_EMPTY",
  "FILE_TOO_LARGE",
  "UNSUPPORTED_FORMAT",
  "DIMENSIONS_TOO_LARGE",
  "CORRUPT_IMAGE",
  "INTERNAL_ERROR",
] as const;

export type UploadErrorCode = (typeof UPLOAD_ERROR_CODES)[number];

/** Public representation of a conversion returned by the API. */
export interface ConversionDto {
  id: string;
  status: ConversionStatus;
  originalFile: {
    filename: string;
    format: InputFormat;
    size: number;
    /** Null for documents whose size is only known after import (PDF, EPS, AI). */
    width: number | null;
    height: number | null;
  };
  engine: string | null;
  /** Options the conversion was queued with; null while UPLOADED. */
  options: ConversionOptions | null;
  output: {
    format: "svg";
    size: number;
    width: number;
    height: number;
  } | null;
  processingTimeMs: number | null;
  error: ConversionError | null;
  createdAt: string;
  updatedAt: string;
  /** When the conversion and its files are deleted automatically. */
  expiresAt: string | null;
  /** Non-fatal notes about the result, e.g. embedded images that were removed. */
  warnings: string[];
}

/** Statuses during which a job is queued or running and can be cancelled. */
export const ACTIVE_CONVERSION_STATUSES = [
  "QUEUED",
  "PROCESSING",
  "OPTIMIZING",
] as const satisfies readonly ConversionStatus[];

export function isActiveStatus(status: ConversionStatus): boolean {
  return (ACTIVE_CONVERSION_STATUSES as readonly ConversionStatus[]).includes(status);
}

/** Error codes recorded on a conversion when its job fails. */
export const CONVERSION_ERROR_CODES = [
  "ENGINE_UNAVAILABLE",
  "ENGINE_FAILED",
  "INVALID_OUTPUT",
  "PROCESSING_TIMEOUT",
  "INPUT_MISSING",
  "QUEUE_UNAVAILABLE",
  "WORKER_FAILURE",
] as const;

export type ConversionErrorCode = (typeof CONVERSION_ERROR_CODES)[number];

/** Shape of every error response body from `/api/v1`. */
export interface ApiErrorBody {
  error: ConversionError;
}
