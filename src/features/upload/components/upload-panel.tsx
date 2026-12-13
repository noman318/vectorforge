"use client";

import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { ConversionSettings } from "@/features/conversion/components/conversion-settings";
import { useConversionActions } from "@/features/conversion/hooks/use-conversion-actions";
import { useConversionPolling } from "@/features/conversion/hooks/use-conversion-polling";
import { FigmaImport } from "@/features/figma/components/figma-import";
import { AutoStartTour } from "@/features/onboarding/components/auto-start-tour";
import { UploadDropzone } from "@/features/upload/components/upload-dropzone";
import { UploadItemRow } from "@/features/upload/components/upload-item-row";
import { useUploadActions } from "@/features/upload/hooks/use-upload-actions";
import {
  selectActiveCount,
  selectHasCompleted,
  selectOrder,
  selectUploadedCount,
  useUploadStore,
} from "@/features/upload/store/upload.store";

export function UploadPanel() {
  const { addFiles, removeFile } = useUploadActions();
  const { cancel, retry } = useConversionActions();
  useConversionPolling();

  const order = useUploadStore(selectOrder);
  const activeCount = useUploadStore(selectActiveCount);
  const uploadedCount = useUploadStore(selectUploadedCount);
  const hasCompleted = useUploadStore(selectHasCompleted);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 md:p-6">
      {/* Tours start the first time their controls appear. */}
      <AutoStartTour id="workspace" />
      {hasCompleted && <AutoStartTour id="results" />}
      <UploadDropzone
        onFiles={addFiles}
        isFull={activeCount >= UPLOAD_LIMITS.maxBatchSize}
      />
      <FigmaImport />

      {order.length > 0 && (
        <section
          aria-label="Uploads"
          data-tour="uploads"
          className="rounded-vf-md border border-vf-border bg-vf-surface shadow-vf-panel"
        >
          <header className="flex items-center justify-between border-b border-vf-border px-4 py-2.5">
            <h2 className="text-sm font-medium">Files</h2>
            <p className="text-xs text-vf-text-secondary">
              <span className="font-mono tabular-nums">
                {uploadedCount}/{UPLOAD_LIMITS.maxBatchSize}
              </span>{" "}
              uploaded
            </p>
          </header>
          <ul className="divide-y divide-vf-border">
            {order.map((id) => (
              <UploadItemRow
                key={id}
                id={id}
                onRemove={removeFile}
                onCancel={cancel}
                onRetry={retry}
              />
            ))}
          </ul>
        </section>
      )}

      <ConversionSettings />
    </div>
  );
}
