"use client";

import { useEffect } from "react";
import { JOB_LIMITS } from "@/lib/config/limits";
import { fetchConversion } from "@/features/conversion/conversion.service";
import { useUploadStore } from "@/features/upload/store/upload.store";
import { isActiveStatus } from "@/types/conversion";

/**
 * Refreshes the status of queued and running conversions every
 * `JOB_LIMITS.statusPollMs` while the page is visible.
 *
 * Reads the store with `getState()` inside the timer instead of subscribing,
 * so status updates do not restart the interval.
 */
export function useConversionPolling() {
  useEffect(() => {
    let inFlight = false;

    const poll = async () => {
      if (inFlight || document.visibilityState === "hidden") return;

      const { items, order } = useUploadStore.getState();
      const active = order.flatMap((itemId) => {
        const status = items[itemId]?.status;
        return status?.kind === "uploaded" && isActiveStatus(status.conversion.status)
          ? [{ itemId, conversionId: status.conversion.id }]
          : [];
      });
      if (active.length === 0) return;

      inFlight = true;
      try {
        await Promise.all(
          active.map(async ({ itemId, conversionId }) => {
            const result = await fetchConversion(conversionId);
            // Transient poll errors are ignored; the next tick retries.
            if (result.ok) useUploadStore.getState().updateConversion(itemId, result.data);
          }),
        );
      } finally {
        inFlight = false;
      }
    };

    const timer = setInterval(poll, JOB_LIMITS.statusPollMs);
    return () => clearInterval(timer);
  }, []);
}
