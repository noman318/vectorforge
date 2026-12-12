"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { NodeView } from "@/features/editor/canvas/node-view";
import { composeTransform } from "@/features/editor/document/serialize-svg";
import { findNode, topLevelAncestorId } from "@/features/editor/document/tree";
import type { Offset } from "@/features/editor/editor.types";
import {
  selectCompare,
  selectDocument,
  selectPan,
  selectSelectedId,
  selectTool,
  selectZoom,
  useEditorStore,
} from "@/features/editor/store/editor.store";
import { selectShowCheckerboard, usePreferencesStore } from "@/store/preferences.store";

/** Screen px a pointer must travel before a press becomes a drag. */
const DRAG_THRESHOLD_PX = 3;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Pointer gesture in progress. Kept in a ref, not state: moves update the
 * DOM directly and only the final result is committed to the store.
 */
type Gesture =
  | { kind: "pan"; pointerId: number; startX: number; startY: number; dx: number; dy: number }
  | {
      kind: "drag";
      pointerId: number;
      nodeId: string;
      element: SVGGraphicsElement;
      baseOffset: Offset;
      baseTransform: string | undefined;
      startX: number;
      startY: number;
      /** Screen px per SVG user unit. */
      unitScale: number;
      moved: boolean;
      delta: Offset;
    }
  | { kind: "split"; pointerId: number };

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export function EditorCanvas({ originalUrl }: { originalUrl: string }) {
  const document = useEditorStore(selectDocument);
  const zoom = useEditorStore(selectZoom);
  const pan = useEditorStore(selectPan);
  const tool = useEditorStore(selectTool);
  const selectedId = useEditorStore(selectSelectedId);
  const compare = useEditorStore(selectCompare);
  const showCheckerboard = usePreferencesStore(selectShowCheckerboard);

  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const contentRef = useRef<SVGGElement>(null);
  const overlayRef = useRef<SVGRectElement>(null);
  const gestureRef = useRef<Gesture | null>(null);

  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [selectionBox, setSelectionBox] = useState<Box | null>(null);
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

  // Measure the selected element in document user units for the outline.
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || !selectedId) {
      setSelectionBox(null);
      return;
    }
    const element = content.querySelector<SVGGraphicsElement>(
      `[data-node-id="${CSS.escape(selectedId)}"]`,
    );
    const toContent = content.getScreenCTM()?.inverse();
    const toScreen = element?.getScreenCTM();
    if (!element || !toContent || !toScreen) {
      setSelectionBox(null);
      return;
    }
    const matrix = toContent.multiply(toScreen);
    const box = element.getBBox();
    const corners = [
      new DOMPoint(box.x, box.y),
      new DOMPoint(box.x + box.width, box.y),
      new DOMPoint(box.x, box.y + box.height),
      new DOMPoint(box.x + box.width, box.y + box.height),
    ].map((point) => point.matrixTransform(matrix));
    const xs = corners.map((point) => point.x);
    const ys = corners.map((point) => point.y);
    setSelectionBox({
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    });
  }, [document, selectedId, zoom]);

  const panMode = tool === "hand" || spaceHeld;

  const unitScale = useCallback(() => {
    if (!document) return 1;
    const { viewBox } = document;
    // The SVG scales its viewBox uniformly ("meet") into width × height.
    return (
      Math.min(document.width / viewBox.width, document.height / viewBox.height) *
      useEditorStore.getState().zoom
    );
  }, [document]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!document || gestureRef.current) return;
    const viewport = event.currentTarget;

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

    const { select } = useEditorStore.getState();
    const hit = (event.target as Element).closest?.("[data-node-id]");
    const hitId = hit && svgRef.current?.contains(hit) ? hit.getAttribute("data-node-id") : null;
    if (!hitId) {
      select(null);
      return;
    }

    // Keep a nested selection (made in the layers panel) when clicking
    // inside it; otherwise select the top-level object under the pointer.
    const selected = selectedId ? findNode(document.elements, selectedId) : null;
    const insideSelection =
      selected !== null &&
      (selected.id === hitId ||
        (selected.type === "group" && findNode(selected.children, hitId) !== null));
    const targetId = insideSelection ? selected.id : topLevelAncestorId(document.elements, hitId);
    if (!targetId) return;
    if (targetId !== selectedId) select(targetId);

    const node = findNode(document.elements, targetId);
    const element = svgRef.current?.querySelector<SVGGraphicsElement>(
      `[data-node-id="${CSS.escape(targetId)}"]`,
    );
    if (!node || !element) return;

    viewport.setPointerCapture(event.pointerId);
    gestureRef.current = {
      kind: "drag",
      pointerId: event.pointerId,
      nodeId: targetId,
      element,
      baseOffset: node.offset,
      baseTransform: node.type === "raw" ? undefined : node.transform,
      startX: event.clientX,
      startY: event.clientY,
      unitScale: unitScale(),
      moved: false,
      delta: { x: 0, y: 0 },
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    if (gesture.kind === "pan") {
      gesture.dx = event.clientX - gesture.startX;
      gesture.dy = event.clientY - gesture.startY;
      if (svgRef.current) {
        svgRef.current.style.transform = `translate(${pan.x + gesture.dx}px, ${pan.y + gesture.dy}px)`;
      }
      return;
    }

    if (gesture.kind === "split") {
      const viewport = viewportRef.current;
      if (!viewport || !document) return;
      const left = viewport.getBoundingClientRect().left + pan.x;
      setSplit(Math.min(1, Math.max(0, (event.clientX - left) / (document.width * zoom))));
      return;
    }

    const dxScreen = event.clientX - gesture.startX;
    const dyScreen = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dxScreen, dyScreen) < DRAG_THRESHOLD_PX) return;
    gesture.moved = true;
    gesture.delta = { x: dxScreen / gesture.unitScale, y: dyScreen / gesture.unitScale };

    const transform = composeTransform(
      { x: gesture.baseOffset.x + gesture.delta.x, y: gesture.baseOffset.y + gesture.delta.y },
      gesture.baseTransform,
    );
    if (transform) gesture.element.setAttribute("transform", transform);
    overlayRef.current?.setAttribute(
      "transform",
      `translate(${gesture.delta.x} ${gesture.delta.y})`,
    );
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (gesture.kind === "pan") {
      setIsPanning(false);
      if (gesture.dx !== 0 || gesture.dy !== 0) {
        useEditorStore.getState().panBy(gesture.dx, gesture.dy);
      }
      return;
    }

    if (gesture.kind === "drag") {
      overlayRef.current?.removeAttribute("transform");
      if (gesture.moved) {
        useEditorStore.getState().execute({
          type: "move",
          nodeId: gesture.nodeId,
          dx: gesture.delta.x,
          dy: gesture.delta.y,
        });
      }
    }
  }

  function onSplitPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    viewportRef.current?.setPointerCapture(event.pointerId);
    gestureRef.current = { kind: "split", pointerId: event.pointerId };
  }

  const cursor = isPanning ? "cursor-grabbing" : panMode ? "cursor-grab" : "cursor-default";

  return (
    <div
      ref={viewportRef}
      role="application"
      aria-label="Canvas"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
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
              <pattern
                id="vf-checker"
                width={16 / unitScale()}
                height={16 / unitScale()}
                patternUnits="userSpaceOnUse"
              >
                <rect width={16 / unitScale()} height={16 / unitScale()} className="fill-vf-surface" />
                <rect width={8 / unitScale()} height={8 / unitScale()} className="fill-vf-surface-muted" />
                <rect
                  x={8 / unitScale()}
                  y={8 / unitScale()}
                  width={8 / unitScale()}
                  height={8 / unitScale()}
                  className="fill-vf-surface-muted"
                />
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
            </g>

            {selectionBox && (
              <rect
                ref={overlayRef}
                x={selectionBox.x}
                y={selectionBox.y}
                width={selectionBox.width}
                height={selectionBox.height}
                fill="none"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
                className="stroke-vf-accent"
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
