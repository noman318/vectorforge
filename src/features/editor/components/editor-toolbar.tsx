"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  Columns2,
  Download,
  Hand,
  Maximize,
  MousePointer2,
  Redo2,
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

export function EditorToolbar({ filename, onExport }: { filename: string; onExport: () => void }) {
  const tool = useEditorStore(selectTool);
  const zoom = useEditorStore(selectZoom);
  const canUndo = useEditorStore(selectCanUndo);
  const canRedo = useEditorStore(selectCanRedo);
  const compare = useEditorStore(selectCompare);
  const isDirty = useEditorStore(selectIsDirty);
  const store = useEditorStore.getState;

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
        <ToolButton label="Select" shortcut="V" pressed={tool === "select"} onClick={() => store().setTool("select")}>
          <MousePointer2 aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Hand" shortcut="H or hold Space" pressed={tool === "hand"} onClick={() => store().setTool("hand")}>
          <Hand aria-hidden className="size-4" />
        </ToolButton>
        <Divider />
        <ToolButton label="Undo" shortcut="Ctrl+Z" disabled={!canUndo} onClick={() => store().undo()}>
          <Undo2 aria-hidden className="size-4" />
        </ToolButton>
        <ToolButton label="Redo" shortcut="Ctrl+Shift+Z" disabled={!canRedo} onClick={() => store().redo()}>
          <Redo2 aria-hidden className="size-4" />
        </ToolButton>
      </div>

      <div className="ml-auto flex items-center gap-1">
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
        <Divider />
        <ToolButton
          label="Compare with original"
          pressed={compare}
          onClick={() => store().setCompare(!compare)}
        >
          <Columns2 aria-hidden className="size-4" />
        </ToolButton>
        <Divider />
        {isDirty && (
          <span className="hidden px-1 text-xs text-vf-warning lg:inline">Unexported edits</span>
        )}
        <button
          type="button"
          onClick={onExport}
          title="Export SVG (Ctrl+E)"
          aria-label="Export SVG"
          className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-vf-sm bg-vf-accent px-2.5 text-sm sm:px-3 font-medium text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-accent-hover"
        >
          <Download aria-hidden className="size-4" />
          <span className="hidden sm:inline">Export</span>
        </button>
      </div>
    </header>
  );
}
