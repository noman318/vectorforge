import { authenticate } from "@/server/auth/session";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { apiError } from "@/server/http/api-response";
import { createUpload } from "@/server/uploads/upload.service";
import type { UploadErrorCode } from "@/types/conversion";

// Room for multipart boundaries and headers on top of the file itself.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const ERROR_STATUS: Record<UploadErrorCode, number> = {
  FILE_MISSING: 400,
  FILE_EMPTY: 400,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_FORMAT: 415,
  DIMENSIONS_TOO_LARGE: 422,
  CORRUPT_IMAGE: 422,
  INTERNAL_ERROR: 500,
};

/**
 * Accepts a single image as multipart form data in the `file` field.
 * Clients upload batches as parallel requests so each file reports its own
 * progress and result.
 */
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const limited = await enforceRateLimit("uploads", auth.id);
  if (limited) return limited;

  const contentLength = Number(request.headers.get("content-length"));
  if (contentLength > UPLOAD_LIMITS.maxFileSizeBytes + MULTIPART_OVERHEAD_BYTES) {
    return apiError(413, "FILE_TOO_LARGE", "The file exceeds the upload size limit.");
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError(400, "FILE_MISSING", "Expected multipart form data.");
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError(400, "FILE_MISSING", "No file was provided in the `file` field.");
  }
  // Checked again on the buffer; this avoids reading an oversized file when
  // Content-Length was absent (chunked uploads).
  if (file.size > UPLOAD_LIMITS.maxFileSizeBytes) {
    return apiError(413, "FILE_TOO_LARGE", "The file exceeds the upload size limit.");
  }

  try {
    const result = await createUpload({
      userId: auth.id,
      filename: file.name,
      data: Buffer.from(await file.arrayBuffer()),
    });

    if (!result.ok) {
      return apiError(ERROR_STATUS[result.code], result.code, result.message);
    }
    return Response.json({ conversion: result.conversion }, { status: 201 });
  } catch (error) {
    console.error("Upload failed", error);
    return apiError(500, "INTERNAL_ERROR", "The upload could not be saved.");
  }
}
