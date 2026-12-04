import "server-only";
import type { ConversionDocument } from "@/server/database/models/conversion.model";
import type { ConversionDto, RasterInputFormat } from "@/types/conversion";

/** Maps a database document to the public API shape. Never leaks storage keys. */
export function toConversionDto(doc: ConversionDocument): ConversionDto {
  return {
    id: doc._id.toString(),
    status: doc.status,
    originalFile: {
      filename: doc.originalFile.filename,
      format: doc.originalFile.format as RasterInputFormat,
      size: doc.originalFile.size,
      width: doc.originalFile.width,
      height: doc.originalFile.height,
    },
    engine: doc.engine ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
