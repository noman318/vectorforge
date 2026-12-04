import type { ConversionDto } from "@/types/conversion";

export interface UploadError {
  code: string;
  message: string;
}

/**
 * Lifecycle of one file in the upload list.
 *
 *   rejected                       (failed client pre-check, never sent)
 *   uploading → verifying → uploaded → removing
 *           ↘           ↘
 *            failed       failed
 *
 * Once `uploaded`, the conversion job's own state lives in
 * `conversion.status` (UPLOADED, QUEUED, PROCESSING, …).
 */
export type UploadStatus =
  | { kind: "rejected"; error: UploadError }
  | { kind: "uploading"; progress: number }
  | { kind: "verifying" }
  | {
      kind: "uploaded";
      /** Latest server snapshot; `conversion.status` is the job state. */
      conversion: ConversionDto;
      /** Message from the last failed convert, cancel or remove request. */
      actionError?: string;
    }
  | { kind: "removing"; conversion: ConversionDto }
  | { kind: "failed"; error: UploadError };

export interface UploadItem {
  /** Client-generated ID. Not the server conversion ID. */
  id: string;
  name: string;
  /** File size in bytes as reported by the browser. */
  size: number;
  status: UploadStatus;
}
