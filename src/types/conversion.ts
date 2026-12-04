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
    format: RasterInputFormat;
    size: number;
    width: number;
    height: number;
  };
  engine: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Shape of every error response body from `/api/v1`. */
export interface ApiErrorBody {
  error: ConversionError;
}
