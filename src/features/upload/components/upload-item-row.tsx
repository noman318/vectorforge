"use client";

import { Loader2, X } from "lucide-react";
import { formatBytes } from "@/lib/format";
import { localFiles } from "@/features/upload/upload.files";
import type { UploadItem } from "@/features/upload/upload.types";
import { selectItem, useUploadStore } from "@/features/upload/store/upload.store";

interface UploadItemRowProps {
  id: string;
  onRemove: (id: string) => void;
}

function StatusLine({ item }: { item: UploadItem }) {
  const { status } = item;
  switch (status.kind) {
    case "uploading": {
      const percent = Math.round(status.progress * 100);
      return (
        <div className="flex items-center gap-2">
          <div
            role="progressbar"
            aria-label={`Uploading ${item.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1 w-32 overflow-hidden rounded-full bg-vf-surface-inset"
          >
            <div
              className="h-full bg-vf-accent transition-[width]"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="font-mono text-xs tabular-nums text-vf-text-secondary">
            {percent}%
          </span>
        </div>
      );
    }
    case "verifying":
      return (
        <span className="flex items-center gap-1.5 text-xs text-vf-text-secondary">
          <Loader2 aria-hidden className="size-3 animate-spin" />
          Verifying image
        </span>
      );
    case "uploaded": {
      const { width, height, format } = status.conversion.originalFile;
      return (
        <span className="text-xs text-vf-text-secondary">
          <span className="text-vf-success">Uploaded</span>
          {" · "}
          <span className="font-mono tabular-nums">
            {width} × {height} px
          </span>
          {" · "}
          {format.toUpperCase()}
          {status.removeError && (
            <span className="block text-vf-danger">{status.removeError}</span>
          )}
        </span>
      );
    }
    case "removing":
      return (
        <span className="flex items-center gap-1.5 text-xs text-vf-text-secondary">
          <Loader2 aria-hidden className="size-3 animate-spin" />
          Removing
        </span>
      );
    case "rejected":
    case "failed":
      return <span className="text-xs text-vf-danger">{status.error.message}</span>;
  }
}

export function UploadItemRow({ id, onRemove }: UploadItemRowProps) {
  const item = useUploadStore(selectItem(id));
  if (!item) return null;

  const previewUrl = localFiles.getPreviewUrl(id);
  const kind = item.status.kind;
  // Removing during verification or deletion could orphan a server record.
  const canRemove = kind !== "verifying" && kind !== "removing";
  const removeLabel = kind === "uploading" ? `Cancel upload of ${item.name}` : `Remove ${item.name}`;
  const showPreview = kind !== "rejected" && previewUrl;

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-vf-sm border border-vf-border bg-vf-surface-muted">
        {showPreview && (
          // A blob: URL from the user's own file; next/image cannot optimise it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="" className="size-full object-contain" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="truncate text-sm font-medium" title={item.name}>
            {item.name}
          </p>
          <span className="shrink-0 font-mono text-xs tabular-nums text-vf-text-tertiary">
            {formatBytes(item.size)}
          </span>
        </div>
        <div className="mt-1" aria-live="polite">
          <StatusLine item={item} />
        </div>
      </div>

      <button
        type="button"
        onClick={() => onRemove(id)}
        disabled={!canRemove}
        aria-label={removeLabel}
        title={removeLabel}
        className="flex size-8 shrink-0 items-center justify-center rounded-vf-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
      >
        <X aria-hidden className="size-4" />
      </button>
    </li>
  );
}
