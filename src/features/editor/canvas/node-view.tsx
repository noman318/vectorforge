"use client";

import { createElement, memo, type SVGProps } from "react";
import { composeTransform } from "@/features/editor/document/serialize-svg";
import type { PaintAttributes, SVGElementNode } from "@/features/editor/editor.types";

type PaintProps = Pick<SVGProps<SVGElement>, "fill" | "stroke" | "strokeWidth" | "fillRule" | "opacity">;

function paintProps(paint: PaintAttributes): PaintProps {
  return {
    fill: paint.fill,
    stroke: paint.stroke,
    strokeWidth: paint.strokeWidth,
    fillRule: paint.fillRule,
    opacity: paint.opacity,
  };
}

/**
 * Renders one model node as SVG. Memoised: tree updates keep the identity of
 * unchanged nodes (see `updateNode`), so only edited nodes re-render.
 *
 * `data-node-id` lets the canvas map pointer targets back to model nodes and
 * move elements directly during a drag.
 */
export const NodeView = memo(function NodeView({ node }: { node: SVGElementNode }) {
  if (!node.visible) return null;

  const transform = composeTransform(node.offset, node.type === "raw" ? undefined : node.transform);

  switch (node.type) {
    case "raw":
      // Raw markup comes only from server-sanitised SVG (see RawNode).
      return (
        <g
          data-node-id={node.id}
          data-base-transform=""
          transform={transform}
          dangerouslySetInnerHTML={{ __html: node.markup }}
        />
      );
    case "group":
      return (
        <g
          data-node-id={node.id}
          data-base-transform={node.transform ?? ""}
          transform={transform}
          {...paintProps(node.paint)}
        >
          {node.children.map((child) => (
            <NodeView key={child.id} node={child} />
          ))}
        </g>
      );
    case "shape":
      return createElement(node.tag, {
        ...node.geometry,
        ...paintProps(node.paint),
        transform,
        "data-node-id": node.id,
        "data-base-transform": node.transform ?? "",
      });
  }
});
