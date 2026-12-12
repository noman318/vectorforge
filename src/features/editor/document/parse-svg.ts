import DOMPurify from "dompurify";
import {
  GEOMETRY_ATTRIBUTES,
  SHAPE_TAGS,
  type PaintAttributes,
  type SVGDocument,
  type SVGElementNode,
  type ShapeTag,
  type ViewBox,
} from "@/features/editor/editor.types";

export class SvgParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SvgParseError";
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Elements dropped on load because they carry no visible content. */
const IGNORED_TAGS = new Set(["title", "desc", "metadata"]);

const TAG_LABELS: Record<ShapeTag | "group", string> = {
  path: "Path",
  rect: "Rectangle",
  circle: "Circle",
  ellipse: "Ellipse",
  line: "Line",
  polyline: "Polyline",
  polygon: "Polygon",
  group: "Group",
};

const CAMEL_CASE_TAGS = ["linearGradient", "radialGradient", "clipPath"];
const CAMEL_CASE_ATTRIBUTES = [
  "viewBox",
  "preserveAspectRatio",
  "gradientUnits",
  "gradientTransform",
  "spreadMethod",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
  "patternUnits",
  "patternContentUnits",
  "patternTransform",
  "pathLength",
  "textLength",
  "lengthAdjust",
];

/**
 * Second, independent sanitising pass for markup the editor inserts
 * verbatim (raw nodes). Server output is already sanitised; DOMPurify here
 * is defence in depth, so a sanitiser bug on one side is not exploitable.
 */
export function purifyRawMarkup(markup: string): string {
  const fragment = DOMPurify.sanitize(`<svg xmlns="${SVG_NS}">${markup}</svg>`, {
    NAMESPACE: SVG_NS,
    PARSER_MEDIA_TYPE: "application/xhtml+xml",
    USE_PROFILES: { svg: true },
    // XML parsing is case-sensitive but DOMPurify's SVG lists are lowercase,
    // so camel-case SVG names must be allowed explicitly.
    ADD_TAGS: CAMEL_CASE_TAGS,
    ADD_ATTR: CAMEL_CASE_ATTRIBUTES,
    RETURN_DOM: true,
  });
  // The result wraps our <svg> wrapper; keep only what was inside it.
  const wrapper = fragment?.firstElementChild;
  if (!wrapper) return "";
  const serializer = new XMLSerializer();
  return Array.from(wrapper.childNodes, (node) => serializer.serializeToString(node)).join("");
}

function isShapeTag(tag: string): tag is ShapeTag {
  return (SHAPE_TAGS as readonly string[]).includes(tag);
}

function parseNumber(value: string | null | undefined): number | undefined {
  if (value === null || value === undefined || value.trim() === "") return undefined;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const PAINT_PROPERTIES = new Set(["fill", "stroke", "stroke-width", "fill-rule", "opacity"]);

/** Reads paint from attributes, letting inline `style` declarations win. */
function readPaint(element: Element): PaintAttributes {
  const values = new Map<string, string>();
  for (const name of PAINT_PROPERTIES) {
    const value = element.getAttribute(name);
    if (value !== null) values.set(name, value.trim());
  }
  for (const declaration of (element.getAttribute("style") ?? "").split(";")) {
    const separator = declaration.indexOf(":");
    if (separator === -1) continue;
    const name = declaration.slice(0, separator).trim().toLowerCase();
    if (PAINT_PROPERTIES.has(name)) values.set(name, declaration.slice(separator + 1).trim());
  }

  const paint: PaintAttributes = {};
  if (values.has("fill")) paint.fill = values.get("fill");
  if (values.has("stroke")) paint.stroke = values.get("stroke");
  const strokeWidth = parseNumber(values.get("stroke-width"));
  if (strokeWidth !== undefined) paint.strokeWidth = strokeWidth;
  const fillRule = values.get("fill-rule");
  if (fillRule === "evenodd" || fillRule === "nonzero") paint.fillRule = fillRule;
  const opacity = parseNumber(values.get("opacity"));
  if (opacity !== undefined) paint.opacity = Math.min(1, Math.max(0, opacity));
  return paint;
}

function parseViewBox(root: Element, width: number, height: number): ViewBox {
  const parts = (root.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
    return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
  }
  return { x: 0, y: 0, width, height };
}

/**
 * Parses SVG markup into the editor model.
 *
 * Runs in the browser (uses DOMParser). Input is expected to be sanitised
 * server output; anything the editor does not model is kept as a read-only
 * raw node rather than silently dropped.
 */
export function parseSvg(markup: string, documentId: string): SVGDocument {
  const xml = new DOMParser().parseFromString(markup, "image/svg+xml");
  if (xml.getElementsByTagName("parsererror").length > 0) {
    throw new SvgParseError("The SVG file could not be read.");
  }

  const root = xml.documentElement;
  if (root.localName !== "svg" || root.namespaceURI !== SVG_NS) {
    throw new SvgParseError("The file is not an SVG document.");
  }

  let nextId = 1;
  const counters = new Map<string, number>();
  const label = (key: string, fallback: string) => {
    const count = (counters.get(key) ?? 0) + 1;
    counters.set(key, count);
    return `${fallback} ${count}`;
  };

  function parseChildren(parent: Element): SVGElementNode[] {
    const nodes: SVGElementNode[] = [];
    for (const element of Array.from(parent.children)) {
      if (element.namespaceURI !== SVG_NS || IGNORED_TAGS.has(element.localName)) continue;

      const tag = element.localName;
      const base = {
        id: `n${nextId++}`,
        visible: element.getAttribute("display") !== "none",
        locked: false,
        transform: element.getAttribute("transform") ?? undefined,
        offset: { x: 0, y: 0 },
        paint: readPaint(element),
      };

      if (tag === "g") {
        nodes.push({
          ...base,
          type: "group",
          name: label("group", TAG_LABELS.group),
          children: parseChildren(element),
        });
      } else if (isShapeTag(tag)) {
        const geometry: Record<string, string> = {};
        for (const name of GEOMETRY_ATTRIBUTES[tag]) {
          const value = element.getAttribute(name);
          if (value !== null) geometry[name] = value;
        }
        nodes.push({ ...base, type: "shape", tag, name: label(tag, TAG_LABELS[tag]), geometry });
      } else {
        nodes.push({
          ...base,
          type: "raw",
          tag,
          name: label(tag, `<${tag}>`),
          markup: purifyRawMarkup(new XMLSerializer().serializeToString(element)),
        });
      }
    }
    return nodes;
  }

  const viewBoxFallbackWidth = parseNumber(root.getAttribute("width")) ?? 0;
  const viewBoxFallbackHeight = parseNumber(root.getAttribute("height")) ?? 0;
  const viewBox = parseViewBox(root, viewBoxFallbackWidth, viewBoxFallbackHeight);
  if (viewBox.width <= 0 || viewBox.height <= 0) {
    throw new SvgParseError("The SVG has no usable dimensions.");
  }

  return {
    id: documentId,
    width: parseNumber(root.getAttribute("width")) ?? viewBox.width,
    height: parseNumber(root.getAttribute("height")) ?? viewBox.height,
    viewBox,
    elements: parseChildren(root),
  };
}
