"use client";

import { useRef, useState, type DragEvent } from "react";
import { ImageUp } from "lucide-react";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { formatBytes } from "@/lib/format";
import { UPLOAD_ACCEPT } from "@/features/upload/upload.validation";

interface UploadDropzoneProps {
  onFiles: (files: File[]) => void;
  /** True when the batch limit is reached; new files would be rejected. */
  isFull: boolean;
}

export function UploadDropzone({ onFiles, isFull }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Counts nested dragenter/dragleave pairs so hovering child elements does
  // not flicker the highlight off.
  const dragDepth = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  function handleDragEnter(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth.current++;
    setIsDragging(true);
  }

  function handleDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (event.dataTransfer.files.length > 0) {
      onFiles(Array.from(event.dataTransfer.files));
    }
  }

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      data-tour="dropzone"
      className={`flex flex-col items-center justify-center rounded-vf-md border border-dashed px-6 py-10 text-center transition-colors ${
        isDragging
          ? "border-vf-accent bg-vf-accent-soft"
          : "border-vf-border-strong bg-vf-surface"
      }`}
    >
      <ImageUp aria-hidden className="mb-3 size-6 text-vf-text-tertiary" />
      <p className="text-sm font-medium">
        {isDragging ? "Drop to upload" : "Drag files here"}
      </p>
      <p className="mt-1 text-xs text-vf-text-secondary">
        Convert PNG, JPEG, WebP or BMP · import SVG, PDF, EPS or AI · up to{" "}
        <span className="font-mono tabular-nums">
          {formatBytes(UPLOAD_LIMITS.maxFileSizeBytes)}
        </span>{" "}
        and{" "}
        <span className="font-mono tabular-nums">
          {UPLOAD_LIMITS.maxWidthPx.toLocaleString("en-US")} ×{" "}
          {UPLOAD_LIMITS.maxHeightPx.toLocaleString("en-US")} px
        </span>
      </p>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isFull}
        className="mt-4 h-9 rounded-vf-sm border border-vf-border-strong bg-vf-surface px-3 text-sm font-medium transition-colors hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset disabled:cursor-not-allowed disabled:text-vf-text-tertiary disabled:hover:bg-vf-surface"
      >
        Choose files
      </button>
      {isFull && (
        <p className="mt-2 text-xs text-vf-text-secondary">
          Batch limit of {UPLOAD_LIMITS.maxBatchSize} files reached.
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={UPLOAD_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="upload-input"
        onChange={(event) => {
          const files = event.currentTarget.files;
          if (files && files.length > 0) onFiles(Array.from(files));
          // Allow selecting the same file again after removing it.
          event.currentTarget.value = "";
        }}
      />
    </div>
  );
}
