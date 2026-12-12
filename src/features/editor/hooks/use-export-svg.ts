"use client";

import { useCallback } from "react";
import { serializeSvg } from "@/features/editor/document/serialize-svg";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { downloadSvg, editedFilename } from "@/features/export/export.service";

/** Serialises the current document, downloads it and clears the unsaved flag. */
export function useExportSvg() {
  return useCallback(() => {
    const { document, source, markExported } = useEditorStore.getState();
    if (!document) return;
    downloadSvg(serializeSvg(document), editedFilename(source?.filename ?? "vectorforge"));
    markExported();
  }, []);
}
