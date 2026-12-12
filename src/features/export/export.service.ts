import { NETWORK_ERROR, readApiError, type ClientError } from "@/lib/api-client";
import type { ExportFormat } from "@/types/export";

/** Triggers a browser download of a blob. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Triggers a browser download of SVG markup. */
export function downloadSvg(markup: string, filename: string): void {
  downloadBlob(new Blob([markup], { type: "image/svg+xml" }), filename);
}

/** `photo.png` → `photo-edited`. */
export function editedBaseName(originalFilename: string): string {
  const dot = originalFilename.lastIndexOf(".");
  const base = (dot > 0 ? originalFilename.slice(0, dot) : originalFilename) || "vectorforge";
  return `${base}-edited`;
}

export type ExportSource =
  | { type: "conversion"; conversionId: string }
  | { type: "markup"; svg: string };

function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded) return decodeURIComponent(encoded[1]);
  return /filename="([^"]+)"/i.exec(header)?.[1] ?? null;
}

/**
 * Requests an export from `POST /api/v1/exports` and downloads it.
 * Never throws: failures are returned for the caller to display.
 */
export async function exportAndDownload(request: {
  source: ExportSource;
  format: ExportFormat;
  width?: number;
  filename?: string;
}): Promise<{ ok: true } | { ok: false; error: ClientError }> {
  try {
    const response = await fetch("/api/v1/exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      return { ok: false, error: readApiError(body, "The export failed.") };
    }
    const filename =
      filenameFromDisposition(response.headers.get("Content-Disposition")) ??
      `${request.filename ?? "vectorforge"}.${request.format === "png" ? "png" : "svg"}`;
    downloadBlob(await response.blob(), filename);
    return { ok: true };
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
}
