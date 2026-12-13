"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  Ban,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  PenTool,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react";
import { formatBytes } from "@/lib/format";
import { conversionResultUrl } from "@/features/conversion/conversion.service";
import { localFiles } from "@/features/upload/upload.files";
import type { UploadItem } from "@/features/upload/upload.types";
import { selectItem, useUploadStore } from "@/features/upload/store/upload.store";
import { isActiveStatus, isDocumentFormat, type ConversionDto } from "@/types/conversion";

interface UploadItemRowProps {
  id: string;
  onRemove: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
}

const iconButtonClass =
  "flex size-8 shrink-0 items-center justify-center rounded-vf-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

function Busy({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-vf-text-secondary">
      <Loader2 aria-hidden className="size-3 animate-spin" />
      {children}
    </span>
  );
}

function Dimensions({ conversion }: { conversion: ConversionDto }) {
  const { width, height, format } = conversion.originalFile;
  // PDF/EPS/AI sizes are only known after import.
  if (width === null || height === null) return <>{format.toUpperCase()}</>;
  return (
    <>
      <span className="font-mono tabular-nums">
        {Math.round(width)} × {Math.round(height)} px
      </span>
      {" · "}
      {format.toUpperCase()}
    </>
  );
}

function ConversionStatusLine({ conversion }: { conversion: ConversionDto }) {
  const isImport = isDocumentFormat(conversion.originalFile.format);
  switch (conversion.status) {
    case "UPLOADED":
      return (
        <span className="text-xs text-vf-text-secondary">
          <span className="text-vf-success">Uploaded</span> · <Dimensions conversion={conversion} />
        </span>
      );
    case "QUEUED":
      return (
        <span className="flex items-center gap-1.5 text-xs text-vf-text-secondary">
          <Clock aria-hidden className="size-3" />
          Queued
        </span>
      );
    // No progress percentage: engines do not report it, so the state is
    // shown as indeterminate rather than faked.
    case "PROCESSING":
      return <Busy>{isImport ? "Importing" : "Converting"}</Busy>;
    case "OPTIMIZING":
      return <Busy>Optimizing SVG</Busy>;
    case "COMPLETED":
      return (
        <span className="text-xs text-vf-text-secondary">
          <span className="text-vf-success">{isImport ? "Imported" : "Converted"}</span>
          {conversion.processingTimeMs !== null && (
            <>
              {" in "}
              <span className="font-mono tabular-nums">
                {(conversion.processingTimeMs / 1000).toFixed(1)} s
              </span>
            </>
          )}
          {conversion.output && (
            <>
              {" · "}
              <span className="font-mono tabular-nums">{formatBytes(conversion.output.size)}</span>{" "}
              SVG
            </>
          )}
        </span>
      );
    case "FAILED":
      return (
        <span className="text-xs text-vf-danger">
          {conversion.error?.message ?? "The conversion failed."}
        </span>
      );
    case "CANCELLED":
      return (
        <span className="flex items-center gap-1.5 text-xs text-vf-text-secondary">
          <Ban aria-hidden className="size-3" />
          Cancelled
        </span>
      );
  }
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
      return <Busy>Verifying image</Busy>;
    case "uploaded":
      return (
        <>
          <ConversionStatusLine conversion={status.conversion} />
          {status.conversion.warnings.map((warning) => (
            <span key={warning} className="mt-0.5 flex items-start gap-1 text-xs text-vf-warning">
              <TriangleAlert aria-hidden className="mt-0.5 size-3 shrink-0" />
              {warning}
            </span>
          ))}
          {status.actionError && (
            <span className="block text-xs text-vf-danger">{status.actionError}</span>
          )}
        </>
      );
    case "removing":
      return <Busy>Removing</Busy>;
    case "rejected":
    case "failed":
      return <span className="text-xs text-vf-danger">{status.error.message}</span>;
  }
}

function RowActions({ item, onRemove, onCancel, onRetry }: { item: UploadItem } & Omit<UploadItemRowProps, "id">) {
  const { status } = item;
  const conversion = status.kind === "uploaded" ? status.conversion : null;

  if (conversion && isActiveStatus(conversion.status)) {
    const label = `Cancel conversion of ${item.name}`;
    return (
      <button type="button" onClick={() => onCancel(item.id)} aria-label={label} title={label} className={iconButtonClass}>
        <Ban aria-hidden className="size-4" />
      </button>
    );
  }

  // Removing during verification or deletion could orphan a server record.
  const canRemove = status.kind !== "verifying" && status.kind !== "removing";
  const removeLabel =
    status.kind === "uploading" ? `Cancel upload of ${item.name}` : `Remove ${item.name}`;

  return (
    <div className="ml-auto flex shrink-0 items-center gap-1" data-tour="row-actions">
      {conversion?.status === "COMPLETED" && (
        <Link
          href={`/editor/${encodeURIComponent(conversion.id)}`}
          className="flex h-8 items-center gap-1.5 rounded-vf-sm px-2.5 text-sm font-medium text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          <PenTool aria-hidden className="size-4" />
          Edit
        </Link>
      )}
      {conversion?.status === "COMPLETED" && (
        <a
          href={`${conversionResultUrl(conversion.id)}?disposition=inline`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open SVG of ${item.name} in a new tab`}
          title="Open SVG"
          className={iconButtonClass}
        >
          <ExternalLink aria-hidden className="size-4" />
        </a>
      )}
      {conversion?.status === "COMPLETED" && (
        <a
          href={conversionResultUrl(conversion.id)}
          download
          className="flex h-8 items-center gap-1.5 rounded-vf-sm px-2.5 text-sm font-medium text-vf-accent transition-colors hover:bg-vf-accent-soft hover:text-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          <Download aria-hidden className="size-4" />
          SVG
        </a>
      )}
      {(conversion?.status === "FAILED" || conversion?.status === "CANCELLED") &&
        (conversion.options || isDocumentFormat(conversion.originalFile.format)) && (
          <button
            type="button"
            onClick={() => onRetry(item.id)}
            aria-label={`Retry conversion of ${item.name}`}
            title="Retry with the same settings"
            className={iconButtonClass}
          >
            <RotateCcw aria-hidden className="size-4" />
          </button>
        )}
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        disabled={!canRemove}
        aria-label={removeLabel}
        title={removeLabel}
        className={iconButtonClass}
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function UploadItemRow({ id, ...actions }: UploadItemRowProps) {
  const item = useUploadStore(selectItem(id));
  if (!item) return null;

  // Once converted, the thumbnail shows the traced SVG instead of the source.
  const completed =
    item.status.kind === "uploaded" && item.status.conversion.status === "COMPLETED"
      ? item.status.conversion
      : null;
  const previewUrl = completed
    ? `${conversionResultUrl(completed.id)}?disposition=inline`
    : localFiles.getPreviewUrl(id);
  // Browsers cannot preview PDF, EPS or AI in an <img>; show an icon until
  // the imported SVG is available. (SVG previews are safe: <img> never runs
  // scripts or loads external resources.)
  const isUnpreviewable = !completed && /\.(pdf|eps|ai)$/i.test(item.name);
  const showPreview = item.status.kind !== "rejected" && previewUrl && !isUnpreviewable;

  return (
    // Wraps the actions onto their own line when the row is too narrow (phones).
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-vf-sm border border-vf-border bg-vf-surface-muted">
        {showPreview && (
          // A blob: URL or a private API response; next/image cannot optimise either.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="" className="size-full object-contain" />
        )}
        {isUnpreviewable && <FileText aria-hidden className="size-5 text-vf-text-tertiary" />}
      </div>

      <div className="min-w-0 flex-1 basis-48">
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

      <RowActions item={item} {...actions} />
    </li>
  );
}
