"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  boxesIntersect,
  boxFromPoints,
  buildShape,
  measureElement,
  type Box,
  type Point,
} from "@/features/editor/canvas/canvas-geometry";
import { NodeView } from "@/features/editor/canvas/node-view";
import { PathEditOverlay } from "@/features/editor/canvas/path-edit-overlay";
import { createAddCommand, createMoveCommand, nextName } from "@/features/editor/document/operations";
import { composeTransform } from "@/features/editor/document/serialize-svg";
import { findNode, isAncestor, topLevelAncestorId } from "@/features/editor/document/tree";
import { SHAPE_TOOLS, type Offset, type ShapeTool, type SVGElementNode } from "@/features/editor/editor.types";
import {
  selectCompare,
  selectDocument,
  selectPan,
  selectPathEdit,
  selectSelectedIds,
  selectTool,
  selectZoom,
  useEditorStore,
} from "@/features/editor/store/editor.store";
import { selectShowCheckerboard, usePreferencesStore } from "@/store/preferences.store";

/** Screen px a pointer must travel before a press becomes a drag. */
const DRAG_THRESHOLD_PX = 3;

const SHAPE_NAMES: Record<ShapeTool, string> = { rect: "Rectangle", ellipse: "Ellipse", line: "Line" };

interface MovingElement {
  element: SVGGraphicsElement;
  baseOffset: Offset;
  baseTransform: string | undefined;
}

/**
 * Pointer gesture in progress. Kept in a ref, not state: moves update the
 * DOM directly (or small local previews) and only the final result is
 * committed to the store as one command.
 */
type Gesture =
  | { kind: "pan"; pointerId: number; startX: number; startY: number; dx: number; dy: number }
  | {
      kind: "move";
      pointerId: number;
      ids: string[];
      elements: MovingElement[];
      startX: number;
      startY: number;
      start: Point;
      moved: boolean;
      delta: Offset;
    }
  | { kind: "marquee"; pointerId: number; start: Point; additive: boolean }
  | { kind: "draw"; pointerId: number; tool: ShapeTool; start: Point }
  | { kind: "split"; pointerId: number };

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** True if the node or any ancestor is locked or hidden. */
function isBlocked(nodes: readonly SVGElementNode[], id: string): boolean {
  for (const node of nodes) {
    if (node.id === id) return node.locked || !node.visible;
    if (node.type === "group" && findNode(node.children, id)) {
      return node.locked || !node.visible || isBlocked(node.children, id);
    }
  }
  return false;
}

export function EditorCanvas({ originalUrl }: { originalUrl: string }) {
  const document = useEditorStore(selectDocument);
  const zoom = useEditorStore(selectZoom);
  const pan = useEditorStore(selectPan);
  const tool = useEditorStore(selectTool);
  const selectedIds = useEditorStore(selectSelectedIds);
  const pathEdit = useEditorStore(selectPathEdit);
  const compare = useEditorStore(selectCompare);
  const showCheckerboard = usePreferencesStore(selectShowCheckerboard);

  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const contentRef = useRef<SVGGElement>(null);
  const overlayRef = useRef<SVGGElement>(null);
  const gestureRef = useRef<Gesture | null>(null);

  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [selectionBoxes, setSelectionBoxes] = useState<Box[]>([]);
  /** Marquee rectangle in document units while dragging on empty space. */
  const [marquee, setMarquee] = useState<Box | null>(null);
  /** Shape being drawn, previewed until the pointer is released. */
  const [draftShape, setDraftShape] = useState<SVGElementNode | null>(null);
  /** Divider position for before/after, 0–1 across the document width. */
  const [split, setSplit] = useState(0.5);

  // Report the viewport size so the store can fit and centre the document.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      useEditorStore.getState().setViewport({ width, height });
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  // Wheel: pan, or zoom around the cursor with Ctrl/Cmd (and trackpad pinch).
  // Registered natively because React wheel listeners are passive.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { zoomBy, panBy } = useEditorStore.getState();
      if (event.ctrlKey || event.metaKey) {
        const rect = viewport.getBoundingClientRect();
        zoomBy(Math.exp(-event.deltaY * 0.002), {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
      } else {
        panBy(-event.deltaX, -event.deltaY);
      }
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, []);

  // Holding Space switches to the hand tool temporarily.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || isEditableTarget(event.target)) return;
      event.preventDefault();
      setSpaceHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpaceHeld(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const elementFor = useCallback(
    (id: string) =>
      contentRef.current?.querySelector<SVGGraphicsElement>(`[data-node-id="${CSS.escape(id)}"]`) ?? null,
    [],
  );

  // Measure selected elements in document user units for their outlines.
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || pathEdit) {
      setSelectionBoxes([]);
      return;
    }
    const boxes: Box[] = [];
    for (const id of selectedIds) {
      const element = elementFor(id);
      const box = element ? measureElement(content, element) : null;
      if (box) boxes.push(box);
    }
    setSelectionBoxes(boxes);
  }, [document, selectedIds, pathEdit, zoom, elementFor]);

  const unitScale = useCallback(() => {
    if (!document) return 1;
    const { viewBox } = document;
    // The SVG scales its viewBox uniformly ("meet") into width × height.
    return (
      Math.min(document.width / viewBox.width, document.height / viewBox.height) *
      useEditorStore.getState().zoom
    );
  }, [document]);

  /** Converts a pointer position to document user units. */
  const toDocument = useCallback((clientX: number, clientY: number): Point => {
    const matrix = contentRef.current?.getScreenCTM()?.inverse();
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix ?? new DOMMatrix());
    return { x: point.x, y: point.y };
  }, []);

  const panMode = tool === "hand" || spaceHeld;
  const shapeTool = (SHAPE_TOOLS as readonly string[]).includes(tool) ? (tool as ShapeTool) : null;

  /** Node ID under the pointer, ignoring locked and hidden content. */
  function hitNodeId(target: EventTarget | null): string | null {
    if (!document) return null;
    const hit = (target as Element | null)?.closest?.("[data-node-id]");
    if (!hit || !contentRef.current?.contains(hit)) return null;
    const id = hit.getAttribute("data-node-id");
    return id && !isBlocked(document.elements, id) ? id : null;
  }

  function startMove(event: ReactPointerEvent<HTMLDivElement>, ids: string[]) {
    if (!document) return;
    const elements: MovingElement[] = [];
    for (const id of ids) {
      const node = findNode(document.elements, id);
      const element = elementFor(id);
      if (node && element) {
        elements.push({ element, baseOffset: node.offset, baseTransform: node.transform });
      }
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = {
      kind: "move",
      pointerId: event.pointerId,
      ids,
      elements,
      startX: event.clientX,
      startY: event.clientY,
      start: toDocument(event.clientX, event.clientY),
      moved: false,
      delta: { x: 0, y: 0 },
    };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!document || gestureRef.current) return;
    const viewport = event.currentTarget;
    const store = useEditorStore.getState();

    // Middle button, hand tool or Space: pan.
    if (event.button === 1 || panMode) {
      event.preventDefault();
      viewport.setPointerCapture(event.pointerId);
      gestureRef.current = {
        kind: "pan",
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        dx: 0,
        dy: 0,
      };
      setIsPanning(true);
      return;
    }
    if (event.button !== 0) return;

    if (shapeTool) {
      viewport.setPointerCapture(event.pointerId);
      const start = toDocument(event.clientX, event.clientY);
      gestureRef.current = { kind: "draw", pointerId: event.pointerId, tool: shapeTool, start };
      return;
    }

    const hitId = hitNodeId(event.target);

    // While editing points, clicking anything other than the path ends it.
    if (store.pathEdit) {
      if (hitId === store.pathEdit.nodeId) {
        store.selectPathHandle(null);
        return;
      }
      store.exitPathEdit();
    }

    if (!hitId) {
      if (!event.shiftKey) store.select(null);
      viewport.setPointerCapture(event.pointerId);
      const start = toDocument(event.clientX, event.clientY);
      gestureRef.current = { kind: "marquee", pointerId: event.pointerId, start, additive: event.shiftKey };
      return;
    }

    // A nested selection (made in the layers panel) stays selected when
    // clicking inside it; otherwise the top-level object is selected.
    const current = store.selectedIds;
    const insideSelection = current.find(
      (id) => id === hitId || isAncestor(document.elements, id, hitId),
    );
    const targetId = insideSelection ?? topLevelAncestorId(document.elements, hitId);
    if (!targetId) return;

    if (event.shiftKey) {
      store.toggleSelection(targetId);
      return;
    }
    if (!insideSelection) store.select(targetId);
    startMove(event, insideSelection ? current : [targetId]);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId || !document) return;

    switch (gesture.kind) {
      case "pan": {
        gesture.dx = event.clientX - gesture.startX;
        gesture.dy = event.clientY - gesture.startY;
        if (svgRef.current) {
          svgRef.current.style.transform = `translate(${pan.x + gesture.dx}px, ${pan.y + gesture.dy}px)`;
        }
        return;
      }
      case "split": {
        const viewport = viewportRef.current;
        if (!viewport) return;
        const left = viewport.getBoundingClientRect().left + pan.x;
        setSplit(Math.min(1, Math.max(0, (event.clientX - left) / (document.width * zoom))));
        return;
      }
      case "marquee": {
        setMarquee(boxFromPoints(gesture.start, toDocument(event.clientX, event.clientY)));
        return;
      }
      case "draw": {
        setDraftShape(
          buildShape(gesture.tool, gesture.start, toDocument(event.clientX, event.clientY), {
            constrain: event.shiftKey,
            defaultSize: 0,
            strokeWidth: document.viewBox.width / 300,
            name: "",
          }),
        );
        return;
      }
      case "move": {
        if (!gesture.moved && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < DRAG_THRESHOLD_PX) {
          return;
        }
        gesture.moved = true;
        const now = toDocument(event.clientX, event.clientY);
        gesture.delta = { x: now.x - gesture.start.x, y: now.y - gesture.start.y };
        for (const moving of gesture.elements) {
          const transform = composeTransform(
            { x: moving.baseOffset.x + gesture.delta.x, y: moving.baseOffset.y + gesture.delta.y },
            moving.baseTransform,
          );
          if (transform) moving.element.setAttribute("transform", transform);
        }
        overlayRef.current?.setAttribute("transform", `translate(${gesture.delta.x} ${gesture.delta.y})`);
        return;
      }
    }
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const store = useEditorStore.getState();
    if (!document) return;

    switch (gesture.kind) {
      case "pan":
        setIsPanning(false);
        if (gesture.dx !== 0 || gesture.dy !== 0) store.panBy(gesture.dx, gesture.dy);
        return;
      case "move": {
        overlayRef.current?.removeAttribute("transform");
        if (!gesture.moved) return;
        const command = createMoveCommand(document, gesture.ids, gesture.delta.x, gesture.delta.y);
        if (command) store.execute(command);
        return;
      }
      case "marquee": {
        setMarquee(null);
        const area = boxFromPoints(gesture.start, toDocument(event.clientX, event.clientY));
        if (area.width === 0 && area.height === 0) return;
        const content = contentRef.current;
        if (!content) return;
        const hits = document.elements
          .filter((node) => node.visible && !node.locked)
          .filter((node) => {
            const element = elementFor(node.id);
            const box = element ? measureElement(content, element) : null;
            return box !== null && boxesIntersect(area, box);
          })
          .map((node) => node.id);
        store.setSelection(gesture.additive ? [...store.selectedIds, ...hits] : hits);
        return;
      }
      case "draw": {
        setDraftShape(null);
        const node = buildShape(gesture.tool, gesture.start, toDocument(event.clientX, event.clientY), {
          constrain: event.shiftKey,
          defaultSize: Math.min(100, document.viewBox.width / 4),
          strokeWidth: Number((document.viewBox.width / 300).toFixed(2)),
          name: nextName(document, SHAPE_NAMES[gesture.tool]),
        });
        store.execute(createAddCommand(document, node));
        // Back to the select tool with the new shape selected, as in design tools.
        store.setTool("select");
        store.select(node.id);
        return;
      }
      case "split":
        return;
    }
  }

  function onDoubleClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!document || shapeTool || panMode) return;
    // The first click captured the pointer on the viewport, so the event
    // target is the viewport itself; hit-test at the pointer position.
    const target = window.document.elementFromPoint(event.clientX, event.clientY);
    const hitId = hitNodeId(target);
    if (hitId) useEditorStore.getState().enterPathEdit(hitId);
  }

  function onSplitPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    viewportRef.current?.setPointerCapture(event.pointerId);
    gestureRef.current = { kind: "split", pointerId: event.pointerId };
  }

  const cursor = isPanning
    ? "cursor-grabbing"
    : panMode
      ? "cursor-grab"
      : shapeTool
        ? "cursor-crosshair"
        : "cursor-default";

  const editedPath =
    document && pathEdit ? findNode(document.elements, pathEdit.nodeId) : null;
  const scale = unitScale();

  return (
    <div
      ref={viewportRef}
      role="application"
      aria-label="Canvas"
      data-tour="editor-canvas"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
      className={`relative min-h-0 flex-1 touch-none overflow-hidden bg-vf-surface-inset select-none ${cursor}`}
    >
      {document && (
        <>
          <svg
            ref={svgRef}
            xmlns="http://www.w3.org/2000/svg"
            width={document.width * zoom}
            height={document.height * zoom}
            viewBox={`${document.viewBox.x} ${document.viewBox.y} ${document.viewBox.width} ${document.viewBox.height}`}
            overflow="visible"
            className="absolute top-0 left-0 shadow-vf-panel"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
          >
            <defs>
              {/* Checkerboard shows transparent areas; constant size on screen. */}
              <pattern id="vf-checker" width={16 / scale} height={16 / scale} patternUnits="userSpaceOnUse">
                <rect width={16 / scale} height={16 / scale} className="fill-vf-surface" />
                <rect width={8 / scale} height={8 / scale} className="fill-vf-surface-muted" />
                <rect x={8 / scale} y={8 / scale} width={8 / scale} height={8 / scale} className="fill-vf-surface-muted" />
              </pattern>
              <clipPath id="vf-compare-clip">
                <rect
                  x={document.viewBox.x + document.viewBox.width * split}
                  y={document.viewBox.y}
                  width={document.viewBox.width * (1 - split)}
                  height={document.viewBox.height}
                />
              </clipPath>
            </defs>

            <rect
              x={document.viewBox.x}
              y={document.viewBox.y}
              width={document.viewBox.width}
              height={document.viewBox.height}
              fill={showCheckerboard ? "url(#vf-checker)" : undefined}
              className={showCheckerboard ? undefined : "fill-vf-surface"}
            />

            {compare && (
              <image
                href={originalUrl}
                x={document.viewBox.x}
                y={document.viewBox.y}
                width={document.viewBox.width}
                height={document.viewBox.height}
                preserveAspectRatio="none"
              />
            )}

            <g ref={contentRef} clipPath={compare ? "url(#vf-compare-clip)" : undefined}>
              {document.elements.map((node) => (
                <NodeView key={node.id} node={node} />
              ))}
              {draftShape && <NodeView node={draftShape} />}
            </g>

            <g ref={overlayRef} pointerEvents="none">
              {selectionBoxes.map((box, index) => (
                <rect
                  key={index}
                  x={box.x}
                  y={box.y}
                  width={box.width}
                  height={box.height}
                  fill="none"
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                  className="stroke-vf-accent"
                />
              ))}
            </g>

            {marquee && (
              <rect
                x={marquee.x}
                y={marquee.y}
                width={marquee.width}
                height={marquee.height}
                strokeWidth={1}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
                className="fill-vf-accent/10 stroke-vf-accent"
              />
            )}

            {editedPath?.type === "shape" && editedPath.tag === "path" && (
              <PathEditOverlay
                node={editedPath}
                contentRef={contentRef}
                unitScale={scale}
                selected={pathEdit?.handle ?? null}
              />
            )}
          </svg>

          {compare && (
            <div
              onPointerDown={onSplitPointerDown}
              role="slider"
              aria-label="Before and after divider"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split * 100)}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") setSplit((value) => Math.max(0, value - 0.05));
                if (event.key === "ArrowRight") setSplit((value) => Math.min(1, value + 0.05));
              }}
              className="absolute top-0 z-10 flex w-4 -translate-x-1/2 cursor-ew-resize justify-center focus-visible:outline-2 focus-visible:outline-vf-accent"
              style={{
                left: pan.x + document.width * zoom * split,
                top: pan.y,
                height: document.height * zoom,
              }}
            >
              <div className="h-full w-0.5 bg-vf-accent" />
              <span className="absolute top-2 right-3 rounded-vf-sm bg-vf-surface px-1.5 py-0.5 text-xs text-vf-text-secondary shadow-vf-panel">
                Original
              </span>
              <span className="absolute top-2 left-3 rounded-vf-sm bg-vf-surface px-1.5 py-0.5 text-xs text-vf-text-secondary shadow-vf-panel">
                Vector
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
