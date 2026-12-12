import "server-only";
import sharp from "sharp";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { decodeBmp } from "@/server/conversion/preprocess/bmp-decoder";
import type { RasterInputFormat } from "@/types/conversion";

/** Formats raster uploads are stored in. BMP is stored as PNG. */
export type StoredRasterFormat = "png" | "jpeg" | "webp";

export const STORED_FORMAT_DETAILS: Record<StoredRasterFormat, { extension: string; mimeType: string }> = {
  png: { extension: "png", mimeType: "image/png" },
  jpeg: { extension: "jpg", mimeType: "image/jpeg" },
  webp: { extension: "webp", mimeType: "image/webp" },
};

export interface ReencodedRaster {
  data: Buffer;
  format: StoredRasterFormat;
  /** Dimensions after applying EXIF orientation. */
  width: number;
  height: number;
}

/**
 * Rebuilds an uploaded image from its decoded pixels.
 *
 * Only pixel data survives: EXIF/XMP/IPTC metadata (including GPS), comments,
 * ICC profiles (colours are converted to sRGB first) and any bytes appended
 * after the image — the usual hiding place in polyglot files — are dropped.
 * EXIF orientation is applied to the pixels because the tag itself is removed.
 */
export async function reencodeRaster(
  data: Buffer,
  format: RasterInputFormat,
): Promise<ReencodedRaster> {
  if (format === "bmp") {
    const decoded = decodeBmp(data);
    const { data: png, info } = await sharp(decoded.data, {
      raw: { width: decoded.width, height: decoded.height, channels: 4 },
    })
      .png({ compressionLevel: 6 })
      .toBuffer({ resolveWithObject: true });
    return { data: png, format: "png", width: info.width, height: info.height };
  }

  const image = sharp(data, {
    limitInputPixels: UPLOAD_LIMITS.maxWidthPx * UPLOAD_LIMITS.maxHeightPx,
    failOn: "truncated",
  }).autoOrient();

  // Sharp writes no metadata unless asked to (`keepMetadata` etc.).
  const encoded =
    format === "png"
      ? image.png({ compressionLevel: 6 })
      : format === "jpeg"
        ? image.jpeg({ quality: 95 })
        : image.webp({ quality: 95 });

  const { data: output, info } = await encoded.toBuffer({ resolveWithObject: true });
  return { data: output, format, width: info.width, height: info.height };
}
