"use client";

import { useId, useState } from "react";
import { Trash2 } from "lucide-react";
import { formatNumber } from "@/features/editor/document/serialize-svg";
import { countNodes } from "@/features/editor/document/tree";
import type { SVGElementNode } from "@/features/editor/editor.types";
import {
  selectDocument,
  selectSelectedNode,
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
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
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
          placeholder={value === "none" ? "none" : "inherit"}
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

function NodeProperties({ node }: { node: SVGElementNode }) {
  const { execute, deleteSelection } = useEditorStore.getState();
  const strokeWidthId = useId();

  const setFill = (to: string | undefined) =>
    execute(
      { type: "changeFill", nodeId: node.id, from: node.paint.fill, to },
      // Dragging the colour picker becomes one undo step.
      { mergeKey: `fill:${node.id}` },
    );

  const setStroke = (to: { stroke: string | undefined; strokeWidth: number | undefined }) =>
    execute(
      {
        type: "changeStroke",
        nodeId: node.id,
        from: { stroke: node.paint.stroke, strokeWidth: node.paint.strokeWidth },
        to,
      },
      { mergeKey: `stroke:${node.id}` },
    );

  const kind = node.type === "shape" ? node.tag : node.type === "group" ? "group" : node.tag;

  return (
    <div className="flex flex-col gap-4 p-3">
      <div>
        <p className="truncate text-sm font-medium">{node.name}</p>
        <p className="font-mono text-xs text-vf-text-tertiary">&lt;{kind === "group" ? "g" : kind}&gt;</p>
      </div>

      {node.type === "raw" ? (
        <p className="text-sm text-vf-text-secondary">
          This element is kept as-is and can be moved, hidden or deleted, but not restyled.
        </p>
      ) : (
        <>
          <ColorField label="Fill" value={node.paint.fill} onChange={setFill} />
          <ColorField
            label="Stroke"
            value={node.paint.stroke}
            onChange={(stroke) =>
              setStroke({
                stroke,
                // A newly added stroke needs a visible width.
                strokeWidth:
                  stroke && stroke !== "none" ? (node.paint.strokeWidth ?? 1) : node.paint.strokeWidth,
              })
            }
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
              value={node.paint.strokeWidth ?? ""}
              placeholder="inherit"
              disabled={!node.paint.stroke || node.paint.stroke === "none"}
              onChange={(event) => {
                const value = event.currentTarget.valueAsNumber;
                if (Number.isFinite(value) && value >= 0) {
                  setStroke({ stroke: node.paint.stroke, strokeWidth: value });
                }
              }}
              className="mt-1 h-8 w-full rounded-vf-sm border border-vf-border bg-vf-surface px-2 font-mono text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent disabled:bg-vf-surface-muted disabled:text-vf-text-tertiary"
            />
          </div>
        </>
      )}

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <dt className="text-vf-text-secondary">Offset X</dt>
        <dd className="text-right font-mono tabular-nums">{formatNumber(node.offset.x)}</dd>
        <dt className="text-vf-text-secondary">Offset Y</dt>
        <dd className="text-right font-mono tabular-nums">{formatNumber(node.offset.y)}</dd>
      </dl>

      <button
        type="button"
        onClick={deleteSelection}
        title="Delete (Delete)"
        className="flex h-8 items-center justify-center gap-1.5 rounded-vf-sm border border-vf-border text-sm text-vf-danger transition-colors hover:border-vf-danger hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
      >
        <Trash2 aria-hidden className="size-4" />
        Delete
      </button>
    </div>
  );
}

export function PropertiesPanel() {
  const document = useEditorStore(selectDocument);
  const node = useEditorStore(selectSelectedNode);
  if (!document) return null;

  return (
    <aside
      aria-label="Properties"
      className="hidden w-64 shrink-0 flex-col overflow-y-auto border-l border-vf-border bg-vf-surface md:flex"
    >
      <header className="flex h-10 shrink-0 items-center border-b border-vf-border px-3">
        <h2 className="text-sm font-medium">{node ? "Selection" : "Document"}</h2>
      </header>
      {node ? (
        <NodeProperties key={node.id} node={node} />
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
            Click an object to edit it. Hold Space and drag to pan; Ctrl + scroll to zoom.
          </p>
        </div>
      )}
    </aside>
  );
}
