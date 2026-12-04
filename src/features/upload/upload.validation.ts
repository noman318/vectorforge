import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { formatBytes } from "@/lib/format";
import type { UploadError } from "@/features/upload/upload.types";

const ACCEPTED_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "bmp"] as const;

/** Value for the file input's `accept` attribute. */
export const UPLOAD_ACCEPT = ACCEPTED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

/**
 * Fast client-side pre-check for immediate feedback. The server repeats every
 * check against the actual file bytes and is the authority.
 */
export function precheckFile(file: Pick<File, "name" | "size">): UploadError | null {
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(extensionOf(file.name))) {
    return {
      code: "UNSUPPORTED_FORMAT",
      message: "Unsupported file type. Upload a PNG, JPEG, WebP or BMP image.",
    };
  }
  if (file.size === 0) {
    return { code: "FILE_EMPTY", message: "The file is empty." };
  }
  if (file.size > UPLOAD_LIMITS.maxFileSizeBytes) {
    return {
      code: "FILE_TOO_LARGE",
      message: `The file is ${formatBytes(file.size)}. The maximum is ${formatBytes(UPLOAD_LIMITS.maxFileSizeBytes)}.`,
    };
  }
  return null;
}

export const BATCH_LIMIT_ERROR: UploadError = {
  code: "BATCH_LIMIT",
  message: `Only ${UPLOAD_LIMITS.maxBatchSize} files can be uploaded at once. Remove a file to add another.`,
};
