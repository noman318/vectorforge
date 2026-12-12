import "server-only";
import type { ConversionDocument } from "@/server/database/models/conversion.model";
import type {
  ConversionDto,
  ConversionOptions,
  InputFormat,
} from "@/types/conversion";

/**
 * Maps a database document to the public API shape. Never leaks storage
 * keys, job IDs or internal timestamps.
 */
export function toConversionDto(doc: ConversionDocument): ConversionDto {
  return {
    id: doc._id.toString(),
    status: doc.status,
    originalFile: {
      filename: doc.originalFile.filename,
      format: doc.originalFile.format as InputFormat,
      size: doc.originalFile.size,
      width: doc.originalFile.width ?? null,
      height: doc.originalFile.height ?? null,
    },
    engine: doc.engine ?? null,
    options: doc.options ? (doc.options as ConversionOptions) : null,
    output: doc.output
      ? {
          format: "svg",
          size: doc.output.size,
          width: doc.output.width,
          height: doc.output.height,
        }
      : null,
    processingTimeMs: doc.processingTimeMs ?? null,
    error: doc.error ? { code: doc.error.code, message: doc.error.message } : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : null,
    warnings: doc.warnings ?? [],
  };
}
