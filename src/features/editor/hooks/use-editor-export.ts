"use client";

import { useCallback } from "react";
import type { ClientError } from "@/lib/api-client";
import { serializeSvg } from "@/features/editor/document/serialize-svg";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { downloadSvg, editedBaseName, exportAndDownload } from "@/features/export/export.service";
import { usePreferencesStore } from "@/store/preferences.store";
import type { ExportFormat } from "@/types/export";

export type ExportResult = { ok: true } | { ok: false; error: ClientError };

/**
 * Exports the current editor document.
 *
 *   svg      serialised in the browser, no server round trip
 *   svg-min  optimised by `POST /api/v1/exports`
 *   png      rendered by `POST /api/v1/exports` at the preferred scale
 *
 * A successful export clears the "unexported edits" flag.
 */
export function useEditorExport() {
  const exportAs = useCallback(async (format: ExportFormat): Promise<ExportResult> => {
    const { document, source, markExported } = useEditorStore.getState();
    if (!document) return { ok: true };

    const svg = serializeSvg(document);
    const baseName = editedBaseName(source?.filename ?? "vectorforge");

    if (format === "svg") {
      downloadSvg(svg, `${baseName}.svg`);
      markExported();
      return { ok: true };
    }

    const result = await exportAndDownload({
      source: { type: "markup", svg },
      format,
      filename: baseName,
      width:
        format === "png"
          ? Math.round(document.width * usePreferencesStore.getState().pngScale)
          : undefined,
    });
    if (result.ok) markExported();
    return result;
  }, []);

  return { exportAs };
}
