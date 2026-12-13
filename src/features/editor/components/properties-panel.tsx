"use client";

import { useId, useState } from "react";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Group,
  Spline,
  Trash2,
  Ungroup,
} from "lucide-react";
import {
  createFillCommand,
  createStrokeCommand,
  type ArrangeDirection,
} from "@/features/editor/document/operations";
import { formatNumber } from "@/features/editor/document/serialize-svg";
import { countNodes, findNode } from "@/features/editor/document/tree";
import type { SVGElementNode } from "@/features/editor/editor.types";
import type { EditorCommand } from "@/features/editor/history/commands";
import {
  isEditablePath,
  selectDocument,
  selectPathEdit,
  selectSelectedIds,
  useEditorStore,
} from "@/features/editor/store/editor.store";

/**
 * Normalises any CSS colour to `#rrggbb` for `<input type="color">`, or
 * null for `none`, unset, gradients and other non-colour paints.
 */
function toHex(value: string | undefined): string | null {
  if (!value || value === "none" || value.startsWith("url(")) return null;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase();
  // Let the browser resolve named and rgb() colours.
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  context.fillStyle = "#000000";
  context.fillStyle = value;
  return /^#[0-9a-f]{6}$/i.test(context.fillStyle) ? context.fillStyle : null;
}

function ColorField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Shown when there is no single value, e.g. "Mixed" for multi-selection. */
  placeholder?: string;
}) {
  const id = useId();
  const hex = toHex(value);
  // The draft belongs to the value it was typed against; when the value
  // changes elsewhere (undo, colour picker) the field shows the new value.
  const [edit, setEdit] = useState<{ base: string | null; text: string } | null>(null);
  const draft = edit && edit.base === hex ? edit.text : (hex ?? "");
  const setDraft = (text: string) => setEdit({ base: hex, text });

  const commitDraft = () => {
    const next = toHex(draft.startsWith("#") ? draft : `#${draft}`);
    if (next && next !== hex) onChange(next);
    setEdit(null);
  };

  return (
    <div>
      <label htmlFor={`${id}-hex`} className="text-xs font-medium text-vf-text-secondary">
        {label}
      </label>
      <div className="mt-1 flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} colour`}
          value={hex ?? "#000000"}
          onChange={(event) => onChange(event.currentTarget.value)}
          className="h-8 w-9 shrink-0 cursor-pointer rounded-vf-sm border border-vf-border bg-vf-surface p-0.5"
        />
        <input
          id={`${id}-hex`}
          type="text"
          value={hex === null && value !== undefined && value !== "none" ? value : draft}
          placeholder={placeholder ?? (value === "none" ? "none" : "inherit")}
          disabled={value !== undefined && value !== "none" && hex === null}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitDraft();
          }}
          spellCheck={false}
          className="h-8 min-w-0 flex-1 rounded-vf-sm border border-vf-border bg-vf-surface px-2 font-mono text-xs uppercase focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent disabled:bg-vf-surface-muted disabled:text-vf-text-tertiary"
        />
        <button
          type="button"
          onClick={() => onChange(value === "none" ? hex ?? "#000000" : "none")}
          aria-pressed={value === "none"}
          className="h-8 shrink-0 rounded-vf-sm border border-vf-border px-2 text-xs text-vf-text-secondary transition-colors hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent aria-pressed:border-vf-accent aria-pressed:bg-vf-accent-soft aria-pressed:text-vf-accent"
        >
          None
        </button>
      </div>
    </div>
  );
}

const actionButton =
  "flex h-8 items-center justify-center gap-1.5 rounded-vf-sm border border-vf-border px-2 text-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

/** The shared value of `pick` across nodes, or MIXED when they differ. */
const MIXED = Symbol("mixed");
function common<T>(nodes: readonly SVGElementNode[], pick: (node: SVGElementNode) => T): T | typeof MIXED {
  const first = pick(nodes[0]);
  return nodes.every((node) => pick(node) === first) ? first : MIXED;
}

const ARRANGE: { direction: ArrangeDirection; label: string; shortcut: string; icon: typeof ArrowUp }[] = [
  { direction: "front", label: "Bring to front", shortcut: "Ctrl+Shift+]", icon: ArrowUpToLine },
  { direction: "forward", label: "Bring forward", shortcut: "Ctrl+]", icon: ArrowUp },
  { direction: "backward", label: "Send backward", shortcut: "Ctrl+[", icon: ArrowDown },
  { direction: "back", label: "Send to back", shortcut: "Ctrl+Shift+[", icon: ArrowDownToLine },
];

function SelectionProperties({ nodes }: { nodes: SVGElementNode[] }) {
  const store = useEditorStore.getState();
  const strokeWidthId = useId();
  const ids = nodes.map((node) => node.id);
  const single = nodes.length === 1 ? nodes[0] : null;
  const paintable = nodes.filter((node) => node.type !== "raw");
  const mergeKey = ids.join(",");

  const fill = paintable.length > 0 ? common(paintable, (node) => node.paint.fill) : undefined;
  const stroke = paintable.length > 0 ? common(paintable, (node) => node.paint.stroke) : undefined;
  const strokeWidth =
    paintable.length > 0 ? common(paintable, (node) => node.paint.strokeWidth) : undefined;
  const hasStroke = paintable.some((node) => node.paint.stroke && node.paint.stroke !== "none");

  const run = (command: EditorCommand | null, key?: string) => {
    if (command) store.execute(command, key ? { mergeKey: key } : undefined);
  };
  const doc = () => useEditorStore.getState().document;

  const setFill = (to: string | undefined) => {
    const document = doc();
    // Dragging the colour picker becomes one undo step.
    if (document) run(createFillCommand(document, ids, to), `fill:${mergeKey}`);
  };
  const setStroke = (to: string | undefined) => {
    const document = doc();
    if (!document) return;
    run(
      createStrokeCommand(document, ids, (paint) => ({
        stroke: to,
        // A newly added stroke needs a visible width.
        strokeWidth: to && to !== "none" ? (paint.strokeWidth ?? 1) : paint.strokeWidth,
      })),
      `stroke:${mergeKey}`,
    );
  };
  const setStrokeWidth = (width: number) => {
    const document = doc();
    if (!document) return;
    run(
      createStrokeCommand(document, ids, (paint) => ({ stroke: paint.stroke, strokeWidth: width })),
      `stroke:${mergeKey}`,
    );
  };

  const kind = single ? (single.type === "shape" ? single.tag : single.type === "group" ? "g" : single.tag) : null;
  const hasGroup = nodes.some((node) => node.type === "group");
  const canEditPoints = single !== null && isEditablePath(single);

  return (
    <div className="flex flex-col gap-4 p-3">
      <div>
        <p className="truncate text-sm font-medium">{single ? single.name : `${nodes.length} objects`}</p>
        {kind && <p className="font-mono text-xs text-vf-text-tertiary">&lt;{kind}&gt;</p>}
        {single?.locked && <p className="mt-1 text-xs text-vf-text-secondary">Locked: unlock it in Layers to move it on the canvas.</p>}
      </div>

      {paintable.length === 0 ? (
        <p className="text-sm text-vf-text-secondary">
          This element is kept as-is and can be moved, hidden or deleted, but not restyled.
        </p>
      ) : (
        <>
          <ColorField
            label="Fill"
            value={fill === MIXED ? undefined : fill}
            placeholder={fill === MIXED ? "Mixed" : undefined}
            onChange={setFill}
          />
          <ColorField
            label="Stroke"
            value={stroke === MIXED ? undefined : stroke}
            placeholder={stroke === MIXED ? "Mixed" : undefined}
            onChange={setStroke}
          />
          <div>
            <label htmlFor={strokeWidthId} className="text-xs font-medium text-vf-text-secondary">
              Stroke width
            </label>
            <input
              id={strokeWidthId}
              type="number"
              min={0}
              step={0.5}
              value={strokeWidth === MIXED || strokeWidth === undefined ? "" : strokeWidth}
              placeholder={strokeWidth === MIXED ? "Mixed" : "inherit"}
              disabled={!hasStroke}
              onChange={(event) => {
                const value = event.currentTarget.valueAsNumber;
                if (Number.isFinite(value) && value >= 0) setStrokeWidth(value);
              }}
              className="mt-1 h-8 w-full rounded-vf-sm border border-vf-border bg-vf-surface px-2 font-mono text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent disabled:bg-vf-surface-muted disabled:text-vf-text-tertiary"
            />
          </div>
        </>
      )}

      {single && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <dt className="text-vf-text-secondary">Offset X</dt>
          <dd className="text-right font-mono tabular-nums">{formatNumber(single.offset.x)}</dd>
          <dt className="text-vf-text-secondary">Offset Y</dt>
          <dd className="text-right font-mono tabular-nums">{formatNumber(single.offset.y)}</dd>
        </dl>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-vf-text-secondary">Arrange</p>
        <div className="grid grid-cols-4 gap-1">
          {ARRANGE.map(({ direction, label, shortcut, icon: Icon }) => (
            <button
              key={direction}
              type="button"
              onClick={() => store.arrangeSelection(direction)}
              aria-label={label}
              title={`${label} (${shortcut})`}
              className={actionButton}
            >
              <Icon aria-hidden className="size-4" />
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => store.groupSelection()}
            title="Group (Ctrl+G)"
            className={actionButton}
          >
            <Group aria-hidden className="size-4" />
            Group
          </button>
          <button
            type="button"
            onClick={() => store.ungroupSelection()}
            disabled={!hasGroup}
            title="Ungroup (Ctrl+Shift+G)"
            className={actionButton}
          >
            <Ungroup aria-hidden className="size-4" />
            Ungroup
          </button>
        </div>
        {canEditPoints && single && (
          <button
            type="button"
            onClick={() => store.enterPathEdit(single.id)}
            title="Edit points (Enter, or double-click the path)"
            className={actionButton}
          >
            <Spline aria-hidden className="size-4" />
            Edit points
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => store.deleteSelection()}
        title="Delete (Delete)"
        className="flex h-8 items-center justify-center gap-1.5 rounded-vf-sm border border-vf-border text-sm text-vf-danger transition-colors hover:border-vf-danger hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
      >
        <Trash2 aria-hidden className="size-4" />
        Delete
      </button>
    </div>
  );
}

function PathEditProperties() {
  const store = useEditorStore.getState();
  const pathEdit = useEditorStore(selectPathEdit);
  return (
    <div className="flex flex-col gap-3 p-3 text-sm">
      <p className="font-medium">Editing points</p>
      <ul className="list-disc space-y-1 pl-4 text-xs text-vf-text-secondary">
        <li>Drag squares to move points; their curve handles follow.</li>
        <li>Drag circles to reshape curves.</li>
        <li>Select a point and press Delete to remove it.</li>
      </ul>
      <button
        type="button"
        onClick={() => store.deleteSelection()}
        disabled={pathEdit?.handle?.kind !== "anchor"}
        className={actionButton}
      >
        <Trash2 aria-hidden className="size-4" />
        Delete point
      </button>
      <button type="button" onClick={() => store.exitPathEdit()} title="Done (Esc)" className={actionButton}>
        Done
      </button>
    </div>
  );
}

export function PropertiesPanel() {
  const document = useEditorStore(selectDocument);
  const selectedIds = useEditorStore(selectSelectedIds);
  const pathEdit = useEditorStore(selectPathEdit);
  if (!document) return null;

  const nodes = selectedIds
    .map((id) => findNode(document.elements, id))
    .filter((node): node is SVGElementNode => node !== null);

  return (
    <aside
      aria-label="Properties"
      data-tour="editor-properties"
      className="hidden w-64 shrink-0 flex-col overflow-y-auto border-l border-vf-border bg-vf-surface md:flex"
    >
      <header className="flex h-10 shrink-0 items-center border-b border-vf-border px-3">
        <h2 className="text-sm font-medium">{nodes.length > 0 ? "Selection" : "Document"}</h2>
      </header>
      {pathEdit ? (
        <PathEditProperties />
      ) : nodes.length > 0 ? (
        <SelectionProperties key={selectedIds.join(",")} nodes={nodes} />
      ) : (
        <div className="p-3">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            <dt className="text-vf-text-secondary">Size</dt>
            <dd className="text-right font-mono tabular-nums">
              {formatNumber(document.width)} × {formatNumber(document.height)}
            </dd>
            <dt className="text-vf-text-secondary">viewBox</dt>
            <dd className="text-right font-mono tabular-nums">
              {[document.viewBox.x, document.viewBox.y, document.viewBox.width, document.viewBox.height]
                .map(formatNumber)
                .join(" ")}
            </dd>
            <dt className="text-vf-text-secondary">Layers</dt>
            <dd className="text-right font-mono tabular-nums">{countNodes(document.elements)}</dd>
          </dl>
          <p className="mt-4 text-xs text-vf-text-tertiary">
            Click an object to edit it; Shift-click or drag across empty space to select several.
            Hold Space and drag to pan; Ctrl + scroll to zoom.
          </p>
        </div>
      )}
    </aside>
  );
}
