"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { EditorCanvas } from "@/features/editor/canvas/editor-canvas";
import { EditorToolbar } from "@/features/editor/components/editor-toolbar";
import { PropertiesPanel } from "@/features/editor/components/properties-panel";
import { parseSvg, SvgParseError } from "@/features/editor/document/parse-svg";
import { useEditorShortcuts } from "@/features/editor/hooks/use-editor-shortcuts";
import { useEditorExport } from "@/features/editor/hooks/use-editor-export";
import { LayersPanel } from "@/features/editor/layers/layers-panel";
import { AutoStartTour } from "@/features/onboarding/components/auto-start-tour";
import { selectIsDirty, useEditorStore } from "@/features/editor/store/editor.store";
import { conversionResultUrl } from "@/features/conversion/conversion.service";
import { usePreferencesStore } from "@/store/preferences.store";
import type { ConversionDto } from "@/types/conversion";

type LoadState = { kind: "loading" } | { kind: "ready" } | { kind: "error"; message: string };

/** Loads the converted SVG into the editor store and lays out the editor. */
export function EditorWorkspace({ conversion }: { conversion: ConversionDto }) {
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const isDirty = useEditorStore(selectIsDirty);
  const { exportAs } = useEditorExport();
  useEditorShortcuts();

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(`${conversionResultUrl(conversion.id)}?disposition=inline`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const document = parseSvg(await response.text(), conversion.id);
        useEditorStore.getState().load(
          document,
          { conversionId: conversion.id, filename: conversion.originalFile.filename },
          { initialZoom: usePreferencesStore.getState().editorInitialZoom },
        );
        setLoad({ kind: "ready" });
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoad({
          kind: "error",
          message:
            error instanceof SvgParseError
              ? error.message
              : "The converted SVG could not be loaded. Try again shortly.",
        });
      }
    })();
    return () => {
      controller.abort();
      useEditorStore.getState().reset();
    };
  }, [conversion.id, conversion.originalFile.filename]);

  // Edits live only in the browser until exported; warn before discarding them.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  return (
    <div className="flex h-dvh min-w-0 flex-col">
      <EditorToolbar
        filename={conversion.originalFile.filename}
        onExport={exportAs}
        // Browsers can show raster and SVG originals, but not PDF, EPS or AI.
        canCompare={!["pdf", "eps", "ai"].includes(conversion.originalFile.format)}
      />
      {load.kind === "ready" ? (
        <div className="flex min-h-0 flex-1">
          <AutoStartTour id="editor" />
          <LayersPanel />
          <EditorCanvas originalUrl={`/api/v1/conversions/${encodeURIComponent(conversion.id)}/original`} />
          <PropertiesPanel />
        </div>
      ) : load.kind === "loading" ? (
        <div className="flex flex-1 items-center justify-center gap-2 bg-vf-surface-inset text-sm text-vf-text-secondary">
          <Loader2 aria-hidden className="size-4 animate-spin" />
          Loading SVG
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 bg-vf-surface-inset p-6 text-center">
          <AlertTriangle aria-hidden className="size-5 text-vf-danger" />
          <p className="text-sm">{load.message}</p>
          <Link href="/convert" className="text-sm font-medium text-vf-accent hover:text-vf-accent-hover">
            Back to Convert
          </Link>
        </div>
      )}
    </div>
  );
}
