import type { ConversionStatus } from "@/types/conversion";

/** User-facing label and text colour class for each status. */
export const STATUS_DISPLAY: Record<ConversionStatus, { label: string; className: string }> = {
  UPLOADED: { label: "Uploaded", className: "text-vf-text-secondary" },
  QUEUED: { label: "Queued", className: "text-vf-text-secondary" },
  PROCESSING: { label: "Converting", className: "text-vf-info" },
  OPTIMIZING: { label: "Optimizing", className: "text-vf-info" },
  COMPLETED: { label: "Completed", className: "text-vf-success" },
  FAILED: { label: "Failed", className: "text-vf-danger" },
  CANCELLED: { label: "Cancelled", className: "text-vf-text-tertiary" },
};
