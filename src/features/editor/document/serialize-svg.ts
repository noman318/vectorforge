import type {
  Offset,
  PaintAttributes,
  SVGDocument,
  SVGElementNode,
} from "@/features/editor/editor.types";

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Trims float noise from editor arithmetic, e.g. 0.30000000000000004. */
export function formatNumber(value: number): string {
  return String(Number(value.toFixed(3)));
}

/** Combined transform: editor offset first, then the source transform. */
export function composeTransform(offset: Offset, transform?: string): string | undefined {
  const parts: string[] = [];
  if (offset.x !== 0 || offset.y !== 0) {
    parts.push(`translate(${formatNumber(offset.x)} ${formatNumber(offset.y)})`);
  }
  if (transform) parts.push(transform);
  return parts.length > 0 ? parts.join(" ") : undefined;
}

function paintAttributes(paint: PaintAttributes): [string, string][] {
  const attributes: [string, string][] = [];
  if (paint.fill !== undefined) attributes.push(["fill", paint.fill]);
  if (paint.fillRule !== undefined) attributes.push(["fill-rule", paint.fillRule]);
  if (paint.stroke !== undefined) attributes.push(["stroke", paint.stroke]);
  if (paint.strokeWidth !== undefined) {
    attributes.push(["stroke-width", formatNumber(paint.strokeWidth)]);
  }
  if (paint.opacity !== undefined) attributes.push(["opacity", formatNumber(paint.opacity)]);
  return attributes;
}

function serializeNode(node: SVGElementNode, indent: string): string {
  if (node.type === "raw") {
    const transform = composeTransform(node.offset, node.transform);
    // Raw markup carries its own transform; editor moves wrap it in a group.
    return transform
      ? `${indent}<g transform="${escapeAttribute(transform)}">${node.markup}</g>`
      : `${indent}${node.markup}`;
  }

  const attributes: [string, string][] = [];
  if (node.type === "shape") {
    attributes.push(...Object.entries(node.geometry));
  }
  attributes.push(...paintAttributes(node.paint));
  const transform = composeTransform(node.offset, node.transform);
  if (transform) attributes.push(["transform", transform]);
  if (!node.visible) attributes.push(["display", "none"]);

  const attributeText = attributes
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join("");

  if (node.type === "shape") return `${indent}<${node.tag}${attributeText}/>`;

  const children = node.children.map((child) => serializeNode(child, `${indent}  `));
  return children.length === 0
    ? `${indent}<g${attributeText}/>`
    : `${indent}<g${attributeText}>\n${children.join("\n")}\n${indent}</g>`;
}

/** Produces standalone SVG markup from the editor model. */
export function serializeSvg(document: SVGDocument): string {
  const { viewBox } = document;
  const viewBoxText = [viewBox.x, viewBox.y, viewBox.width, viewBox.height]
    .map(formatNumber)
    .join(" ");
  const body = document.elements.map((node) => serializeNode(node, "  ")).join("\n");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${formatNumber(document.width)}" ` +
    `height="${formatNumber(document.height)}" viewBox="${viewBoxText}">\n${body}\n</svg>\n`
  );
}
