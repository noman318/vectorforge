import "server-only";
import sharp from "sharp";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { BmpFormatError, readBmpHeader } from "@/server/conversion/preprocess/bmp-header";
import { detectRasterFormat } from "@/server/validation/file-signature";
import type { RasterInputFormat, UploadErrorCode } from "@/types/conversion";

export type ImageValidationResult =
  | { ok: true; format: RasterInputFormat; width: number; height: number }
  | { ok: false; code: UploadErrorCode; message: string };

const MB = 1024 * 1024;
const MAX_PIXELS = UPLOAD_LIMITS.maxWidthPx * UPLOAD_LIMITS.maxHeightPx;

function reject(code: UploadErrorCode, message: string): ImageValidationResult {
  return { ok: false, code, message };
}

function checkDimensions(width: number, height: number) {
  if (width > UPLOAD_LIMITS.maxWidthPx || height > UPLOAD_LIMITS.maxHeightPx) {
    return reject(
      "DIMENSIONS_TOO_LARGE",
      `Image is ${width} × ${height} px. The maximum is ${UPLOAD_LIMITS.maxWidthPx} × ${UPLOAD_LIMITS.maxHeightPx} px.`,
    );
  }
  return null;
}

/**
 * Authoritative validation for an uploaded raster image.
 *
 * Order matters: cheap checks (size, signature, header dimensions) run before
 * any decoding so oversized or hostile files are rejected without allocating
 * large pixel buffers.
 */
export async function validateRasterImage(
  buffer: Buffer,
): Promise<ImageValidationResult> {
  if (buffer.length === 0) {
    return reject("FILE_EMPTY", "The file is empty.");
  }
  if (buffer.length > UPLOAD_LIMITS.maxFileSizeBytes) {
    return reject(
      "FILE_TOO_LARGE",
      `The file exceeds the ${UPLOAD_LIMITS.maxFileSizeBytes / MB} MB limit.`,
    );
  }

  const format = detectRasterFormat(buffer);
  if (!format) {
    return reject(
      "UNSUPPORTED_FORMAT",
      "Unsupported file type. Upload PNG, JPEG, WebP or BMP to convert, or SVG, PDF, EPS or AI to import.",
    );
  }

  if (format === "bmp") {
    try {
      const { width, height } = readBmpHeader(buffer);
      return checkDimensions(width, height) ?? { ok: true, format, width, height };
    } catch (error) {
      if (error instanceof BmpFormatError) {
        return reject("CORRUPT_IMAGE", error.message);
      }
      throw error;
    }
  }

  let width: number;
  let height: number;
  try {
    // Header-only read; does not decode pixels.
    const metadata = await sharp(buffer, { limitInputPixels: false }).metadata();
    width = metadata.width;
    height = metadata.height;
  } catch {
    return reject("CORRUPT_IMAGE", "The image could not be read.");
  }

  const dimensionError = checkDimensions(width, height);
  if (dimensionError) return dimensionError;

  try {
    // Decode the whole image into a small thumbnail. This catches truncated
    // or corrupt pixel data while keeping memory bounded, because libvips
    // streams rows and shrinks on load where the format allows it.
    await sharp(buffer, { limitInputPixels: MAX_PIXELS, failOn: "truncated" })
      .resize(64, 64, { fit: "inside" })
      .raw()
      .toBuffer();
  } catch {
    return reject("CORRUPT_IMAGE", "The image data is corrupt or incomplete.");
  }

  return { ok: true, format, width, height };
}
