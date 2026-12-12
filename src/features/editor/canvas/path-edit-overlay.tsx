"use client";

import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  controlAnchor,
  handlePosition,
  listHandles,
  moveHandle,
  parsePathData,
  serializePathData,
  type PathHandle,
  type PathSegment,
  type Point,
} from "@/features/editor/document/path-data";
import type { ShapeNode } from "@/features/editor/editor.types";
import { useEditorStore } from "@/features/editor/store/editor.store";

/** On-screen handle sizes in px, independent of zoom. */
const ANCHOR_PX = 7;
const CONTROL_PX = 3.5;

const sameHandle = (a: PathHandle | null, b: PathHandle) =>
  a !== null &&
  a.kind === b.kind &&
  a.segment === b.segment &&
  (a.kind === "anchor" || (b.kind === "control" && a.which === b.which));

interface Drag {
  pointerId: number;
  handle: PathHandle;
  start: Point;
  base: PathSegment[];
  moved: boolean;
}

/**
 * Anchor and control-point handles for the path being point-edited.
 *
 * Handles are drawn in the canvas content space; the path's own transform
 * (and its ancestors') is applied through the element's CTM so handles sit
 * exactly on the rendered path. Drags update the path's `d` in the DOM
 * directly and commit one UpdatePathCommand on release.
 */
export function PathEditOverlay({
  node,
  contentRef,
  unitScale,
  selected,
}: {
  node: ShapeNode;
  contentRef: React.RefObject<SVGGElement | null>;
  /** Screen px per content unit. */
  unitScale: number;
  selected: PathHandle | null;
}) {
  const d = node.geometry.d ?? "";
  const segments = useMemo(() => parsePathData(d), [d]);
  const [draft, setDraft] = useState<PathSegment[] | null>(null);
  const [matrix, setMatrix] = useState<DOMMatrix | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const shown = draft ?? segments;

  // Map from the path's coordinate system to the content group's.
  useLayoutEffect(() => {
    const content = contentRef.current;
    const element = content?.querySelector<SVGGraphicsElement>(`[data-node-id="${CSS.escape(node.id)}"]`);
    const toContent = content?.getScreenCTM()?.inverse();
    const toScreen = element?.getScreenCTM();
    setMatrix(toContent && toScreen ? toContent.multiply(toScreen) : null);
  }, [contentRef, node, unitScale]);

  if (!matrix) return null;
  const inverse = matrix.inverse();
  const toContent = (p: Point) => new DOMPoint(p.x, p.y).matrixTransform(matrix);
  const contentPoint = (event: ReactPointerEvent) => {
    const screenToContent = contentRef.current?.getScreenCTM()?.inverse();
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(screenToContent ?? new DOMMatrix());
  };

  const pathElement = () =>
    contentRef.current?.querySelector<SVGPathElement>(`[data-node-id="${CSS.escape(node.id)}"]`) ?? null;

  function onPointerDown(event: ReactPointerEvent<SVGElement>, handle: PathHandle) {
    event.stopPropagation();
    if (event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    useEditorStore.getState().selectPathHandle(handle);
    dragRef.current = { pointerId: event.pointerId, handle, start: contentPoint(event), base: segments, moved: false };
  }

  function onPointerMove(event: ReactPointerEvent<SVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const now = contentPoint(event);
    // Convert the content-space delta into the path's own coordinates.
    const a = new DOMPoint(drag.start.x, drag.start.y).matrixTransform(inverse);
    const b = new DOMPoint(now.x, now.y).matrixTransform(inverse);
    const next = moveHandle(drag.base, drag.handle, b.x - a.x, b.y - a.y);
    drag.moved = true;
    pathElement()?.setAttribute("d", serializePathData(next));
    setDraft(next);
  }

  function onPointerUp(event: ReactPointerEvent<SVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (drag.moved && draft) {
      useEditorStore.getState().execute({
        type: "updatePath",
        nodeId: node.id,
        from: d,
        to: serializePathData(draft),
      });
    }
    setDraft(null);
  }

  const handles = listHandles(shown);
  const anchorSize = ANCHOR_PX / unitScale;
  const controlRadius = CONTROL_PX / unitScale;
  const events = { onPointerMove, onPointerUp, onPointerCancel: onPointerUp };

  return (
    <g data-testid="path-edit-overlay">
      {/* Handle lines from each control point to its anchor. */}
      {handles.map((handle, index) => {
        if (handle.kind !== "control") return null;
        const control = handlePosition(shown, handle);
        const anchor = controlAnchor(shown, handle);
        if (!control || !anchor) return null;
        const p = toContent(control);
        const q = toContent(anchor);
        return (
          <line
            key={`l${index}`}
            x1={q.x}
            y1={q.y}
            x2={p.x}
            y2={p.y}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
            className="stroke-vf-info"
          />
        );
      })}
      {handles.map((handle, index) => {
        const position = handlePosition(shown, handle);
        if (!position) return null;
        const p = toContent(position);
        const isSelected = sameHandle(selected, handle);
        return handle.kind === "anchor" ? (
          <rect
            key={`h${index}`}
            data-testid="path-anchor"
            x={p.x - anchorSize / 2}
            y={p.y - anchorSize / 2}
            width={anchorSize}
            height={anchorSize}
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
            className={`cursor-move stroke-vf-accent ${isSelected ? "fill-vf-accent" : "fill-vf-surface"}`}
            onPointerDown={(event) => onPointerDown(event, handle)}
            {...events}
          />
        ) : (
          <circle
            key={`h${index}`}
            data-testid="path-control"
            cx={p.x}
            cy={p.y}
            r={controlRadius}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            className={`cursor-move stroke-vf-info ${isSelected ? "fill-vf-info" : "fill-vf-surface"}`}
            onPointerDown={(event) => onPointerDown(event, handle)}
            {...events}
          />
        );
      })}
    </g>
  );
}
