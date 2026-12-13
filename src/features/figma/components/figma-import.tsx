"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { importFromFigma } from "@/features/figma/figma.service";
import { useUploadStore } from "@/features/upload/store/upload.store";

/**
 * "Import from Figma" on the Convert page. Imported frames are added to the
 * upload list as already-uploaded documents whose import is queued.
 */
export function FigmaImport() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string; needsConnect?: boolean } | null>(null);
  const inputId = useId();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const url = String(new FormData(form).get("url") ?? "");
    setPending(true);
    setMessage(null);
    const result = await importFromFigma(url);
    setPending(false);

    if (!result.ok) {
      setMessage({
        tone: "error",
        text: result.error.message,
        needsConnect: result.error.code === "INVALID_TOKEN" || result.error.code === "NOT_CONFIGURED",
      });
      return;
    }

    const { conversions, failed, truncated } = result.data;
    useUploadStore.getState().addItems(
      conversions.map((conversion) => ({
        id: crypto.randomUUID(),
        name: conversion.originalFile.filename,
        size: conversion.originalFile.size,
        status: { kind: "uploaded", conversion },
      })),
    );
    form.reset();
    const notes = [
      `Imported ${conversions.length} frame${conversions.length === 1 ? "" : "s"}.`,
      truncated ? "Only the first 10 frames of the page were imported; link a specific frame to import others." : "",
      ...failed.map((item) => `${item.name}: ${item.message}`),
    ].filter(Boolean);
    setMessage({ tone: failed.length > 0 ? "error" : "info", text: notes.join(" ") });
  }

  return (
    <div className="text-sm" data-tour="figma-import">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-vf-sm font-medium text-vf-text-secondary hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
      >
        <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
        Import from Figma
      </button>
      {open && (
        <form onSubmit={onSubmit} className="mt-2 flex flex-col gap-2">
          <label htmlFor={inputId} className="sr-only">
            Figma file or frame link
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              name="url"
              type="url"
              required
              placeholder="https://www.figma.com/design/…"
              className="h-9 min-w-0 flex-1 rounded-vf-sm border border-vf-border bg-vf-surface px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
            />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-9 items-center gap-2 rounded-vf-sm border border-vf-border-strong bg-vf-surface px-3 font-medium transition-colors hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:opacity-60"
            >
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              Import
            </button>
          </div>
          <p className="text-xs text-vf-text-tertiary">
            Link a frame to import just that frame, or a file to import the frames on its first page.
          </p>
          {message && (
            <p role={message.tone === "error" ? "alert" : "status"} className={`text-xs ${message.tone === "error" ? "text-vf-danger" : "text-vf-text-secondary"}`}>
              {message.text}{" "}
              {message.needsConnect && (
                <Link href="/settings" className="font-medium text-vf-accent hover:text-vf-accent-hover">
                  Open Settings
                </Link>
              )}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
