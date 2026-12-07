import "server-only";
import type { CustomPlugin, XastElement, XastParent } from "svgo";

/**
 * Elements allowed in output and imported SVGs. Anything else, including
 * `script`, `foreignObject`, `iframe`, `image`, `style`, `a` and animation
 * elements, is removed together with its children.
 */
const ALLOWED_ELEMENTS = new Set([
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "title",
  "desc",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "pattern",
]);

/** Elements that draw visible geometry. */
export const SHAPE_ELEMENTS = new Set([
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
]);

const LINK_ATTRIBUTES = new Set(["href", "xlink:href"]);

/** `url(...)` references that point anywhere other than a local fragment. */
const EXTERNAL_URL = /url\(\s*['"]?\s*(?!#)/i;
const DANGEROUS_VALUE = /javascript:|vbscript:|data:|expression\s*\(|@import/i;

export interface SanitizeReport {
  removedElements: Map<string, number>;
  removedAttributes: number;
}

function isUnsafeAttribute(name: string, value: string): boolean {
  const lower = name.toLowerCase();
  if (lower.startsWith("on")) return true; // event handlers
  if (LINK_ATTRIBUTES.has(lower)) return !value.trim().startsWith("#");
  if (DANGEROUS_VALUE.test(value)) return true;
  if (EXTERNAL_URL.test(value)) return true;
  // Namespaced attributes other than links and xml:space are not needed.
  if (lower.includes(":") && lower !== "xml:space" && !lower.startsWith("xmlns")) return true;
  return false;
}

/**
 * SVGO plugin that enforces an allowlist of elements and strips event
 * handlers, script URLs and external references. Runs before any other
 * plugin so later plugins only ever see safe content.
 */
export function createSanitizePlugin(report: SanitizeReport): CustomPlugin {
  return {
    name: "vectorforgeSanitize",
    fn: () => ({
      element: {
        enter(node: XastElement, parentNode: XastParent) {
          if (!ALLOWED_ELEMENTS.has(node.name)) {
            report.removedElements.set(
              node.name,
              (report.removedElements.get(node.name) ?? 0) + 1,
            );
            parentNode.children = parentNode.children.filter((child) => child !== node);
            return;
          }

          for (const [name, value] of Object.entries(node.attributes)) {
            if (isUnsafeAttribute(name, value)) {
              delete node.attributes[name];
              report.removedAttributes++;
            }
          }

          // A <use> whose external link was stripped references nothing.
          if (node.name === "use" && !node.attributes.href && !node.attributes["xlink:href"]) {
            parentNode.children = parentNode.children.filter((child) => child !== node);
          }
        },
      },
    }),
  };
}
