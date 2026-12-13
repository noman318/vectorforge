"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Columns2,
  Download,
  Circle,
  Hand,
  Loader2,
  Maximize,
  MousePointer2,
  Redo2,
  Slash,
  Square,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  selectCanRedo,
  selectCanUndo,
  selectCompare,
  selectIsDirty,
  selectTool,
  selectZoom,
  useEditorStore,
} from "@/features/editor/store/editor.store";
import type { ExportResult } from "@/features/editor/hooks/use-editor-export";
import { ExportMenu } from "@/features/export/components/export-menu";
import { selectDefaultExportFormat, usePreferencesStore } from "@/store/preferences.store";
import { EXPORT_FORMAT_LABELS, type ExportFormat } from "@/types/export";

const ZOOM_STEP = 1.25;

function ToolButton({
  label,
  shortcut,
  onClick,
  disabled,
  pressed,
  children,
  className = "",
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={title}
      className={`flex size-8 items-center justify-center rounded-vf-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent aria-pressed:bg-vf-accent-soft aria-pressed:text-vf-accent ${className}`}
    >
      {children}
    </button>
  );
}

const Divider = () => <div aria-hidden className="mx-1 h-5 w-px bg-vf-border" />;

const EXPORT_ITEMS = [
  { id: "svg", label: "SVG", hint: "Exactly as edited" },
  { id: "svg-min", label: "Minified SVG", hint: "Smaller file, rounded coordinates" },
  { id: "png", label: "PNG", hint: "Scale set in Settings" },
] as const satisfies readonly { id: ExportFormat; label: string; hint: string }[];

export function EditorToolbar({
  filename,
  onExport,
  canCompare,
}: {
  filename: string;
  onExport: (format: ExportFormat) => Promise<ExportResult>;
  /** False when the original cannot be displayed (PDF, EPS, AI). */
  canCompare: boolean;
}) {
  const defaultFormat = usePreferencesStore(selectDefaultExportFormat);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  async function runExport(format: ExportFormat) {
    setIsExporting(true);
    setExportError(null);
    try {
      const result = await onExport(format);
      if (!result.ok) setExportError(result.error.message);
    } finally {
      setIsExporting(false);
    }
  }

  const tool = useEditorStore(selectTool);
  const zoom = useEditorStore(selectZoom);
  const canUndo = useEditorStore(selectCanUndo);
  const canRedo = useEditorStore(selectCanRedo);
  const compare = useEditorStore(selectCompare);
  const isDirty = useEditorStore(selectIsDirty);
  const store = useEditorStore.getState;

  // Ctrl/⌘+E exports in the default format. Handled here because the toolbar
  // owns the export progress and error state.
  const exportDefault = useEffectEvent(() => {
    void runExport(usePreferencesStore.getState().defaultExportFormat);
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "e") {
        event.preventDefault();
        exportDefault();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-vf-border bg-vf-surface px-2">
      <Link
        href="/convert"
        aria-label="Back to Convert"
        title="Back to Convert"
        className="flex size-8 items-center justify-center rounded-vf-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
      >
        <ArrowLeft aria-hidden className="size-4" />
      </Link>
      <div className="mr-2 min-w-0 px-1">
        <p className="truncate text-sm font-medium" title={filename}>
          {filename}
        </p>
      </div>

      {/* Editing tools: tablet and up. Phones get preview and export only. */}
      <div className="hidden items-center gap-1 md:flex">
        <Divider />
        <div className="flex items-center gap-1" data-tour="editor-tools">
        <ToolButton label="Select" shortcut="V" pressed={tool === "select"} onClick={() => store().setTool("select")}>
          <MousePointer2 aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Hand" shortcut="H or hold Space" pressed={tool === "hand"} onClick={() => store().setTool("hand")}>
          <Hand aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Rectangle" shortcut="R" pressed={tool === "rect"} onClick={() => store().setTool("rect")}>
          <Square aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Ellipse" shortcut="E" pressed={tool === "ellipse"} onClick={() => store().setTool("ellipse")}>
          <Circle aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Line" shortcut="L" pressed={tool === "line"} onClick={() => store().setTool("line")}>
          <Slash aria-hidden className="size-4" />
        </ToolButton>
        </div>
        <Divider />
        <div className="flex items-center gap-1" data-tour="editor-history">
        <ToolButton label="Undo" shortcut="Ctrl+Z" disabled={!canUndo} onClick={() => store().undo()}>
          <Undo2 aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Redo" shortcut="Ctrl+Shift+Z" disabled={!canRedo} onClick={() => store().redo()}>
          <Redo2 aria-hidden className="size-4" />
        </ToolButton>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <div className="flex items-center gap-1" data-tour="editor-zoom">
        <ToolButton
          label="Zoom out"
          shortcut="−"
          onClick={() => store().zoomBy(1 / ZOOM_STEP)}
          className="hidden sm:flex"
        >
          <ZoomOut aria-hidden className="size-4" />
        </ToolButton>
        <button
          type="button"
          onClick={() => store().actualSize()}
          title="Actual size (Shift+0)"
          aria-label={`Zoom ${Math.round(zoom * 100)}%, reset to actual size`}
          className="h-8 w-14 rounded-vf-sm font-mono text-xs tabular-nums text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          {Math.round(zoom * 100)}%
        </button>
        <ToolButton
          label="Zoom in"
          shortcut="+"
          onClick={() => store().zoomBy(ZOOM_STEP)}
          className="hidden sm:flex"
        >
          <ZoomIn aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Fit to screen" shortcut="Shift+1" onClick={() => store().fitToScreen()}>
          <Maximize aria-hidden className="size-4" />
        </ToolButton>
        </div>
        <Divider />
        <div data-tour="editor-compare">
        <ToolButton
          label={canCompare ? "Compare with original" : "Comparison is not available for this file type"}
          pressed={canCompare && compare}
          disabled={!canCompare}
          onClick={() => store().setCompare(!compare)}
        >
          <Columns2 aria-hidden className="size-4" />
        </ToolButton>
        </div>
        <Divider />
        {exportError ? (
          <span role="alert" className="hidden max-w-56 truncate px-1 text-xs text-vf-danger lg:inline" title={exportError}>
            {exportError}
          </span>
        ) : (
          isDirty && <span className="hidden px-1 text-xs text-vf-warning lg:inline">Unexported edits</span>
        )}
        <div className="ml-1 flex items-center" data-tour="editor-export">
          <button
            type="button"
            onClick={() => void runExport(defaultFormat)}
            disabled={isExporting}
            title={`Export ${EXPORT_FORMAT_LABELS[defaultFormat]} (Ctrl+E)`}
            aria-label={`Export ${EXPORT_FORMAT_LABELS[defaultFormat]}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-l-vf-sm bg-vf-accent px-2.5 text-sm font-medium text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-accent-hover disabled:opacity-60 sm:px-3"
          >
            {isExporting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Download aria-hidden className="size-4" />}
            <span className="hidden sm:inline">Export</span>
          </button>
          <ExportMenu
            label="More export formats"
            items={EXPORT_ITEMS}
            onSelect={(id) => runExport(id as ExportFormat)}
            triggerClassName="inline-flex h-8 items-center rounded-r-vf-sm border-l border-vf-accent-hover bg-vf-accent px-1.5 text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:opacity-60"
          >
            <span className="sr-only">More formats</span>
          </ExportMenu>
        </div>
      </div>
    </header>
  );
}
