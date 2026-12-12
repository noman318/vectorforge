"use client";

import { useCallback } from "react";
import {
  cancelConversionRequest,
  startConversionRequest,
} from "@/features/conversion/conversion.service";
import { useUploadStore } from "@/features/upload/store/upload.store";
import { isDocumentFormat, type ConversionOptions } from "@/types/conversion";

/** Returns the server conversion ID of an uploaded item, or null. */
function conversionIdOf(itemId: string): string | null {
  const status = useUploadStore.getState().items[itemId]?.status;
  return status?.kind === "uploaded" ? status.conversion.id : null;
}

/** Start, retry and cancel commands for uploaded items on `/convert`. */
export function useConversionActions() {
  const start = useCallback(async (itemId: string, options: ConversionOptions | null) => {
    const conversionId = conversionIdOf(itemId);
    if (!conversionId) return;

    const store = useUploadStore.getState();
    const result = await startConversionRequest(conversionId, options);
    if (result.ok) store.updateConversion(itemId, result.data);
    else store.setActionError(itemId, result.error.message);
  }, []);

  /** Starts several items in parallel with the same options. */
  const startMany = useCallback(
    async (itemIds: readonly string[], options: ConversionOptions) => {
      await Promise.all(itemIds.map((id) => start(id, options)));
    },
    [start],
  );

  /**
   * Re-runs a failed or cancelled conversion with its previous options.
   * Document imports have no options and are simply re-queued.
   */
  const retry = useCallback(
    async (itemId: string) => {
      const status = useUploadStore.getState().items[itemId]?.status;
      if (status?.kind !== "uploaded") return;
      const { conversion } = status;
      if (isDocumentFormat(conversion.originalFile.format)) await start(itemId, null);
      else if (conversion.options) await start(itemId, conversion.options);
    },
    [start],
  );

  const cancel = useCallback(async (itemId: string) => {
    const conversionId = conversionIdOf(itemId);
    if (!conversionId) return;

    const store = useUploadStore.getState();
    const result = await cancelConversionRequest(conversionId);
    if (result.ok) store.updateConversion(itemId, result.data);
    else store.setActionError(itemId, result.error.message);
  }, []);

  return { startMany, retry, cancel };
}
