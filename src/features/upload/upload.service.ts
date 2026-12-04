import type { UploadError } from "@/features/upload/upload.types";
import type { ApiErrorBody, ConversionDto } from "@/types/conversion";

export type UploadResult =
  | { ok: true; conversion: ConversionDto }
  | { ok: false; error: UploadError };

const NETWORK_ERROR: UploadError = {
  code: "NETWORK_ERROR",
  message: "The upload was interrupted. Check your connection and try again.",
};

function readError(body: unknown, fallback: string): UploadError {
  const error = (body as Partial<ApiErrorBody> | null)?.error;
  if (error && typeof error.code === "string" && typeof error.message === "string") {
    return error;
  }
  return { code: "INTERNAL_ERROR", message: fallback };
}

export interface UploadRequest {
  promise: Promise<UploadResult>;
  abort: () => void;
}

/**
 * Uploads one file to `POST /api/v1/uploads`.
 *
 * Uses XMLHttpRequest rather than `fetch` because `fetch` cannot report
 * upload progress. `onProgress` receives real byte fractions (0..1);
 * `onSent` fires once every byte has been sent and the server is validating.
 * An aborted request never settles, so callers do not handle it as an error.
 */
export function uploadFile(
  file: File,
  callbacks: { onProgress: (fraction: number) => void; onSent: () => void },
): UploadRequest {
  const xhr = new XMLHttpRequest();

  const promise = new Promise<UploadResult>((resolve) => {
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) callbacks.onProgress(event.loaded / event.total);
    };
    xhr.upload.onload = () => callbacks.onSent();
    xhr.onerror = () => resolve({ ok: false, error: NETWORK_ERROR });
    xhr.onload = () => {
      const body: unknown = xhr.response;
      if (xhr.status === 201) {
        const conversion = (body as { conversion?: ConversionDto } | null)?.conversion;
        if (conversion) {
          resolve({ ok: true, conversion });
          return;
        }
      }
      resolve({ ok: false, error: readError(body, "The upload failed.") });
    };
  });

  const formData = new FormData();
  formData.append("file", file);
  xhr.open("POST", "/api/v1/uploads");
  xhr.responseType = "json";
  xhr.send(formData);

  return { promise, abort: () => xhr.abort() };
}

/** Deletes an upload that has not started processing. */
export async function deleteUploadedConversion(
  conversionId: string,
): Promise<{ ok: true } | { ok: false; error: UploadError }> {
  try {
    const response = await fetch(`/api/v1/conversions/${encodeURIComponent(conversionId)}`, {
      method: "DELETE",
    });
    // 404 means it is already gone, which is the outcome the user asked for.
    if (response.ok || response.status === 404) return { ok: true };
    const body: unknown = await response.json().catch(() => null);
    return { ok: false, error: readError(body, "The file could not be removed.") };
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
}
