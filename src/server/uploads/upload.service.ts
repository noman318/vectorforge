import "server-only";
import { RETENTION } from "@/lib/config/limits";
import { toConversionDto } from "@/server/conversions/conversion.dto";
import { connectToDatabase } from "@/server/database/connection";
import { ConversionAssetModel } from "@/server/database/models/conversion-asset.model";
import {
  ConversionModel,
  type ConversionDocument,
} from "@/server/database/models/conversion.model";
import { createStorageKey, getStorage } from "@/server/storage";
import {
  getConversion,
  startConversion,
} from "@/server/conversions/conversion-records.service";
import { reencodeRaster, STORED_FORMAT_DETAILS } from "@/server/uploads/reencode-raster";
import { validateDocument } from "@/server/validation/document-validation";
import { validateRasterImage } from "@/server/validation/image-validation";
import {
  isDocumentFormat,
  type ConversionDto,
  type DocumentInputFormat,
  type InputFormat,
  type UploadErrorCode,
} from "@/types/conversion";

const MAX_FILENAME_LENGTH = 255;

/** Keeps only the base name and strips control characters. Display use only. */
export function sanitizeFilename(name: string): string {
  const baseName = name.split(/[\\/]/).pop() ?? "";
  const cleaned = baseName.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (cleaned || "untitled").slice(0, MAX_FILENAME_LENGTH);
}

export type CreateUploadResult =
  | { ok: true; conversion: ConversionDto }
  | { ok: false; code: UploadErrorCode; message: string };

/** Storage details for vector/document originals, which are kept as uploaded. */
const DOCUMENT_STORAGE: Record<DocumentInputFormat, { extension: string; mimeType: string }> = {
  svg: { extension: "svg", mimeType: "image/svg+xml" },
  pdf: { extension: "pdf", mimeType: "application/pdf" },
  eps: { extension: "eps", mimeType: "application/postscript" },
  // Inkscape picks its importer by extension; AI files are PDF-based.
  ai: { extension: "ai", mimeType: "application/pdf" },
};

interface PreparedUpload {
  format: InputFormat;
  width: number | null;
  height: number | null;
  stored: { data: Buffer; extension: string; mimeType: string };
}

/**
 * Validates and prepares an upload for storage.
 *
 *   raster     re-encoded from decoded pixels (see reencodeRaster)
 *   documents  kept byte-for-byte; they are only ever parsed by the worker
 *              (SVG through the sanitiser, PDF/EPS/AI by Inkscape) and served
 *              back with a sandboxing CSP
 */
async function prepareUpload(
  filename: string,
  data: Buffer,
): Promise<{ ok: true; upload: PreparedUpload } | { ok: false; code: UploadErrorCode; message: string }> {
  const document = await validateDocument(data, filename);
  if (document) {
    if (!document.ok) return document;
    return {
      ok: true,
      upload: {
        format: document.format,
        width: document.width,
        height: document.height,
        stored: { data, ...DOCUMENT_STORAGE[document.format] },
      },
    };
  }

  const validation = await validateRasterImage(data);
  if (!validation.ok) return validation;

  let reencoded;
  try {
    reencoded = await reencodeRaster(data, validation.format);
  } catch {
    return { ok: false, code: "CORRUPT_IMAGE", message: "The image data is corrupt or incomplete." };
  }
  return {
    ok: true,
    upload: {
      format: validation.format,
      width: reencoded.width,
      height: reencoded.height,
      stored: { data: reencoded.data, ...STORED_FORMAT_DETAILS[reencoded.format] },
    },
  };
}

/**
 * Validates an upload, stores it privately and records it as a conversion.
 * `originalFile` describes what the user uploaded; the asset describes what
 * is stored.
 *
 * Raster images wait in UPLOADED for the user to choose conversion options.
 * Vector documents need no options, so their import is queued immediately.
 *
 * MongoDB is not guaranteed to support transactions in development
 * (standalone server), so partial writes are rolled back manually.
 */
export async function createUpload(input: {
  filename: string;
  data: Buffer;
  /** Owner of the new conversion. */
  userId: string;
}): Promise<CreateUploadResult> {
  const prepared = await prepareUpload(input.filename, input.data);
  if (!prepared.ok) return prepared;

  const { format, width, height, stored } = prepared.upload;
  const storage = getStorage();
  const storageKey = createStorageKey("uploads", stored.extension);

  await connectToDatabase();
  await storage.put(storageKey, stored.data);

  let conversion: ConversionDocument | undefined;
  try {
    conversion = await ConversionModel.create({
      userId: input.userId,
      originalFile: {
        filename: sanitizeFilename(input.filename),
        format,
        size: input.data.length,
        ...(width !== null && height !== null ? { width, height } : {}),
      },
      status: "UPLOADED",
      expiresAt: new Date(Date.now() + RETENTION.conversionTtlMs),
    });

    await ConversionAssetModel.create({
      conversionId: conversion._id,
      kind: "original",
      storageKey,
      mimeType: stored.mimeType,
      size: stored.data.length,
      ...(width !== null && height !== null ? { width: Math.round(width), height: Math.round(height) } : {}),
    });
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    if (conversion) {
      await ConversionModel.deleteOne({ _id: conversion._id }).catch(() => undefined);
    }
    throw error;
  }

  if (isDocumentFormat(format)) {
    // A queue failure is recorded on the conversion (FAILED, retryable), so
    // the upload itself still succeeds.
    await startConversion(conversion._id.toString(), null, input.userId);
    const queued = await getConversion(conversion._id.toString(), input.userId);
    if (queued) return { ok: true, conversion: queued };
  }

  return { ok: true, conversion: toConversionDto(conversion) };
}
