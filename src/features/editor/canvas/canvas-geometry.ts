import type { SVGElementNode, ShapeTool } from "@/features/editor/editor.types";
import { createNodeId } from "@/features/editor/document/operations";
import { formatNumber } from "@/features/editor/document/serialize-svg";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Bounding box of an element in the coordinate space of `container`. */
export function measureElement(container: SVGGraphicsElement, element: SVGGraphicsElement): Box | null {
  const toContainer = container.getScreenCTM()?.inverse();
  const toScreen = element.getScreenCTM();
  if (!toContainer || !toScreen) return null;
  let box: DOMRect;
  try {
    box = element.getBBox();
  } catch {
    return null; // not rendered (e.g. display: none)
  }
  const matrix = toContainer.multiply(toScreen);
  const corners = [
    new DOMPoint(box.x, box.y),
    new DOMPoint(box.x + box.width, box.y),
    new DOMPoint(box.x, box.y + box.height),
    new DOMPoint(box.x + box.width, box.y + box.height),
  ].map((point) => point.matrixTransform(matrix));
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

export function boxFromPoints(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}

export function boxesIntersect(a: Box, b: Box): boolean {
  return a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
}

/** Default fill for drawn shapes; document content, not interface colour. */
const SHAPE_FILL = "#c9d0d7";
const LINE_STROKE = "#171a1d";

/**
 * Builds the node for a shape drawn from `start` to `end` (document user
 * units). Shift constrains rectangles and ellipses to squares and circles,
 * and lines to 45° steps. A click without dragging gives a default size.
 */
export function buildShape(
  tool: ShapeTool,
  start: Point,
  end: Point,
  options: { constrain: boolean; defaultSize: number; strokeWidth: number; name: string },
): SVGElementNode {
  let dx = end.x - start.x;
  let dy = end.y - start.y;
  const tiny = Math.hypot(dx, dy) < options.defaultSize / 50;
  if (tiny) {
    dx = options.defaultSize;
    dy = tool === "line" ? 0 : options.defaultSize;
  }

  if (options.constrain) {
    if (tool === "line") {
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const length = Math.hypot(dx, dy);
      dx = Math.cos(angle) * length;
      dy = Math.sin(angle) * length;
    } else {
      const size = Math.max(Math.abs(dx), Math.abs(dy));
      dx = Math.sign(dx || 1) * size;
      dy = Math.sign(dy || 1) * size;
    }
  }

  const n = formatNumber;
  const base = {
    id: createNodeId(),
    name: options.name,
    visible: true,
    locked: false,
    offset: { x: 0, y: 0 },
  };

  if (tool === "line") {
    return {
      ...base,
      type: "shape",
      tag: "line",
      geometry: { x1: n(start.x), y1: n(start.y), x2: n(start.x + dx), y2: n(start.y + dy) },
      paint: { stroke: LINE_STROKE, strokeWidth: options.strokeWidth },
    };
  }

  const box = boxFromPoints(start, { x: start.x + dx, y: start.y + dy });
  if (tool === "rect") {
    return {
      ...base,
      type: "shape",
      tag: "rect",
      geometry: { x: n(box.x), y: n(box.y), width: n(box.width), height: n(box.height) },
      paint: { fill: SHAPE_FILL },
    };
  }
  return {
    ...base,
    type: "shape",
    tag: "ellipse",
    geometry: {
      cx: n(box.x + box.width / 2),
      cy: n(box.y + box.height / 2),
      rx: n(box.width / 2),
      ry: n(box.height / 2),
    },
    paint: { fill: SHAPE_FILL },
  };
}
