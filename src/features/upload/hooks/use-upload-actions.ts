"use client";

import { useCallback } from "react";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { localFiles } from "@/features/upload/upload.files";
import { deleteUploadedConversion, uploadFile } from "@/features/upload/upload.service";
import type { UploadItem } from "@/features/upload/upload.types";
import { BATCH_LIMIT_ERROR, precheckFile } from "@/features/upload/upload.validation";
import { countActiveItems, useUploadStore } from "@/features/upload/store/upload.store";
import { isActiveStatus } from "@/types/conversion";

function startUpload(id: string, file: File) {
  const store = useUploadStore.getState();
  const request = uploadFile(file, {
    onProgress: (fraction) => store.setProgress(id, fraction),
    onSent: () => store.markVerifying(id),
  });
  localFiles.setAbort(id, request.abort);

  void request.promise.then((result) => {
    localFiles.setAbort(id, undefined);
    if (result.ok) store.markUploaded(id, result.conversion);
    else store.markFailed(id, result.error);
  });
}

/**
 * Upload commands for the `/convert` page. The only writer to the upload
 * store; components call these instead of store actions directly.
 */
export function useUploadActions() {
  const addFiles = useCallback((files: Iterable<File>) => {
    // Read the current state once; `addItems` is applied in a single update.
    let activeCount = countActiveItems(useUploadStore.getState());
    const newItems: UploadItem[] = [];
    const toStart: Array<{ id: string; file: File }> = [];

    for (const file of files) {
      const id = crypto.randomUUID();
      localFiles.register(id, file);

      const error =
        precheckFile(file) ??
        (activeCount >= UPLOAD_LIMITS.maxBatchSize ? BATCH_LIMIT_ERROR : null);

      if (error) {
        newItems.push({ id, name: file.name, size: file.size, status: { kind: "rejected", error } });
        continue;
      }

      activeCount++;
      newItems.push({
        id,
        name: file.name,
        size: file.size,
        status: { kind: "uploading", progress: 0 },
      });
      toStart.push({ id, file });
    }

    useUploadStore.getState().addItems(newItems);
    for (const { id, file } of toStart) startUpload(id, file);
  }, []);

  const removeFile = useCallback(async (id: string) => {
    const store = useUploadStore.getState();
    const item = store.items[id];
    if (!item) return;

    switch (item.status.kind) {
      case "uploaded": {
        const { conversion } = item.status;
        // A queued or running job must be cancelled first.
        if (isActiveStatus(conversion.status)) return;

        // Never converted: delete the upload so it does not linger on the
        // server. Converted, failed or cancelled items stay in History and
        // are only removed from this list.
        if (conversion.status === "UPLOADED") {
          store.markRemoving(id);
          const result = await deleteUploadedConversion(conversion.id);
          if (!result.ok) {
            store.restoreAfterFailedRemoval(id, result.error.message);
            return;
          }
        }
        break;
      }
      case "verifying":
      case "removing":
        // The server is mid-request; removing now could orphan a record.
        return;
      case "uploading":
      case "rejected":
      case "failed":
        break;
    }

    localFiles.release(id); // aborts an in-flight upload
    store.removeItem(id);
  }, []);

  return { addFiles, removeFile };
}
