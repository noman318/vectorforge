"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Download, Loader2, PenTool, Trash2 } from "lucide-react";
import { deleteConversionAction } from "@/app/(workspace)/history/actions";
import { ExportMenu } from "@/features/export/components/export-menu";
import { exportAndDownload } from "@/features/export/export.service";
import { isActiveStatus, type ConversionDto } from "@/types/conversion";
import { EXPORT_FORMAT_LABELS, EXPORT_FORMATS, type ExportFormat } from "@/types/export";
import { usePreferencesStore } from "@/store/preferences.store";

const iconButton =
  "flex size-8 items-center justify-center rounded-vf-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-40";

const EXPORT_ITEMS = EXPORT_FORMATS.map((format) => ({ id: format, label: EXPORT_FORMAT_LABELS[format] }));

/** Edit, export and delete actions for one History row. */
export function HistoryRowActions({ conversion }: { conversion: ConversionDto }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const completed = conversion.status === "COMPLETED";
  const active = isActiveStatus(conversion.status);
  const name = conversion.originalFile.filename;

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteConversionAction(conversion.id);
      if (!result.ok) {
        setError(result.message);
        setConfirming(false);
      }
    });
  }

  async function handleExport(format: string) {
    setError(null);
    const pngScale = usePreferencesStore.getState().pngScale;
    const result = await exportAndDownload({
      source: { type: "conversion", conversionId: conversion.id },
      format: format as ExportFormat,
      width:
        format === "png" && conversion.output
          ? Math.min(4096, Math.round(conversion.output.width * pngScale))
          : undefined,
    });
    if (!result.ok) setError(result.error.message);
  }

  return (
    <div className="ml-auto flex flex-col items-end gap-1" data-tour="history-row-actions">
      <div className="flex items-center gap-1">
        {completed && (
          <>
            <Link href={`/editor/${encodeURIComponent(conversion.id)}`} aria-label={`Edit ${name}`} title="Edit" className={iconButton}>
              <PenTool aria-hidden className="size-4" />
            </Link>
            <ExportMenu
              label={`Export ${name}`}
              items={EXPORT_ITEMS}
              onSelect={handleExport}
              triggerClassName={`${iconButton} w-auto gap-0.5 px-1.5`}
            >
              <Download aria-hidden className="size-4" />
            </ExportMenu>
          </>
        )}
        {confirming ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleDelete}
              disabled={isPending}
              className="inline-flex h-8 items-center gap-1.5 rounded-vf-sm border border-vf-danger px-2 text-xs font-medium text-vf-danger transition-colors hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:opacity-60"
            >
              {isPending && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={isPending}
              className="h-8 rounded-vf-sm px-2 text-xs text-vf-text-secondary transition-colors hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
            >
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={active}
            aria-label={`Delete ${name}`}
            title={active ? "Cancel the conversion before deleting it" : "Delete"}
            className={iconButton}
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="max-w-56 text-right text-xs text-vf-danger">
          {error}
        </p>
      )}
    </div>
  );
}
