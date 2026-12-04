import "server-only";
import type { RasterInputFormat } from "@/types/conversion";

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0) {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46]; // "RIFF"
const WEBP = [0x57, 0x45, 0x42, 0x50]; // "WEBP" at offset 8
const BMP = [0x42, 0x4d]; // "BM"

/**
 * Identifies a supported raster format from its leading bytes.
 *
 * The file name and client-supplied MIME type are never trusted; this is the
 * authoritative format check. Returns `null` for anything unsupported.
 */
export function detectRasterFormat(bytes: Uint8Array): RasterInputFormat | null {
  if (startsWith(bytes, PNG)) return "png";
  if (startsWith(bytes, JPEG)) return "jpeg";
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return "webp";
  if (startsWith(bytes, BMP)) return "bmp";
  return null;
}
