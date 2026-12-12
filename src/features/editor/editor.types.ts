/**
 * Editor document model.
 *
 * The editor works on this explicit model, not on SVG markup. Markup is
 * parsed into it once on load (`document/parse-svg.ts`) and produced from it
 * on export (`document/serialize-svg.ts`). All coordinates are in SVG user
 * units of the document's `viewBox`.
 */

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SVGDocument {
  id: string;
  /** Display size of the document (the original image size), in px. */
  width: number;
  height: number;
  viewBox: ViewBox;
  /** Top-level nodes, painted in order (later nodes on top). */
  elements: SVGElementNode[];
}

export interface Offset {
  x: number;
  y: number;
}

/** Presentation attributes the editor understands and edits. */
export interface PaintAttributes {
  /** CSS colour, `none`, or undefined to inherit. */
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillRule?: "nonzero" | "evenodd";
  /** 0–1. */
  opacity?: number;
}

interface BaseNode {
  /** Editor-generated ID, stable for the lifetime of the loaded document. */
  id: string;
  /** Label shown in the layers panel. */
  name: string;
  visible: boolean;
  /** Locked nodes cannot be selected or moved on the canvas. */
  locked: boolean;
  /**
   * Transform kept verbatim from the source markup (or composed when a
   * group is ungrouped). For raw nodes it wraps the markup, which keeps
   * its own transform.
   */
  transform?: string;
  /**
   * Translation applied by the editor (moves), in SVG user units of the
   * parent's coordinate system. Serialised in front of `transform`.
   */
  offset: Offset;
  paint: PaintAttributes;
}

export const SHAPE_TAGS = [
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
] as const;

export type ShapeTag = (typeof SHAPE_TAGS)[number];

/** Geometry attribute names allowed per shape tag. */
export const GEOMETRY_ATTRIBUTES: Record<ShapeTag, readonly string[]> = {
  path: ["d"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"],
  polyline: ["points"],
  polygon: ["points"],
};

export interface ShapeNode extends BaseNode {
  type: "shape";
  tag: ShapeTag;
  /** Geometry attributes from `GEOMETRY_ATTRIBUTES[tag]`, verbatim. */
  geometry: Record<string, string>;
}

export interface GroupNode extends BaseNode {
  type: "group";
  children: SVGElementNode[];
}

/**
 * Markup the editor does not model (e.g. `defs`, gradients, text). Kept
 * verbatim so it still renders and exports, but cannot be edited. Comes only
 * from SVGs that passed the server-side sanitiser.
 */
export interface RawNode extends BaseNode {
  type: "raw";
  tag: string;
  markup: string;
}

export type SVGElementNode = ShapeNode | GroupNode | RawNode;

/** Canvas tools. Shape tools draw a new shape by dragging. */
export type EditorTool = "select" | "hand" | "rect" | "ellipse" | "line";

export const SHAPE_TOOLS = ["rect", "ellipse", "line"] as const satisfies readonly EditorTool[];
export type ShapeTool = (typeof SHAPE_TOOLS)[number];
