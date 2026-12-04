import "server-only";
import mongoose from "mongoose";
import { toConversionDto } from "@/server/conversions/conversion.dto";
import { connectToDatabase } from "@/server/database/connection";
import { ConversionAssetModel } from "@/server/database/models/conversion-asset.model";
import {
  ConversionModel,
  type ConversionDocument,
} from "@/server/database/models/conversion.model";
import { createStorageKey, getStorage } from "@/server/storage";
import { validateRasterImage } from "@/server/validation/image-validation";
import type {
  ConversionDto,
  RasterInputFormat,
  UploadErrorCode,
} from "@/types/conversion";

const FORMAT_DETAILS: Record<RasterInputFormat, { extension: string; mimeType: string }> = {
  png: { extension: "png", mimeType: "image/png" },
  jpeg: { extension: "jpg", mimeType: "image/jpeg" },
  webp: { extension: "webp", mimeType: "image/webp" },
  bmp: { extension: "bmp", mimeType: "image/bmp" },
};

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

/**
 * Validates an uploaded image, stores it privately and records it as a
 * conversion with status UPLOADED.
 *
 * MongoDB is not guaranteed to support transactions in development
 * (standalone server), so partial writes are rolled back manually.
 */
export async function createUpload(input: {
  filename: string;
  data: Buffer;
}): Promise<CreateUploadResult> {
  const validation = await validateRasterImage(input.data);
  if (!validation.ok) return validation;

  const { format, width, height } = validation;
  const { extension, mimeType } = FORMAT_DETAILS[format];
  const storage = getStorage();
  const storageKey = createStorageKey("uploads", extension);

  await connectToDatabase();
  await storage.put(storageKey, input.data);

  let conversion: ConversionDocument | undefined;
  try {
    conversion = await ConversionModel.create({
      originalFile: {
        filename: sanitizeFilename(input.filename),
        format,
        size: input.data.length,
        width,
        height,
      },
      status: "UPLOADED",
    });

    await ConversionAssetModel.create({
      conversionId: conversion._id,
      kind: "original",
      storageKey,
      mimeType,
      size: input.data.length,
      width,
      height,
    });
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined);
    if (conversion) {
      await ConversionModel.deleteOne({ _id: conversion._id }).catch(() => undefined);
    }
    throw error;
  }

  return { ok: true, conversion: toConversionDto(conversion) };
}

export async function getConversion(id: string): Promise<ConversionDto | null> {
  if (!mongoose.isValidObjectId(id)) return null;

  await connectToDatabase();
  const doc = await ConversionModel.findById(id).lean<ConversionDocument>();
  return doc ? toConversionDto(doc) : null;
}

export type DeleteUploadResult = "deleted" | "not_found" | "not_deletable";

/**
 * Deletes an upload that has not entered processing, along with its stored
 * files. Conversions in any other status are left untouched.
 */
export async function deleteUpload(id: string): Promise<DeleteUploadResult> {
  if (!mongoose.isValidObjectId(id)) return "not_found";

  await connectToDatabase();

  // Atomic: only removes the record while it is still UPLOADED, so a job that
  // is queued concurrently cannot lose its input file.
  const deleted = await ConversionModel.findOneAndDelete({
    _id: id,
    status: "UPLOADED",
  }).lean();

  if (!deleted) {
    const exists = await ConversionModel.exists({ _id: id });
    return exists ? "not_deletable" : "not_found";
  }

  const assets = await ConversionAssetModel.find({ conversionId: id }).lean();
  const storage = getStorage();
  await Promise.all(assets.map((asset) => storage.delete(asset.storageKey)));
  await ConversionAssetModel.deleteMany({ conversionId: id });

  return "deleted";
}
