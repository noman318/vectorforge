import "server-only";
import { optimize, type CustomPlugin, type XastElement } from "svgo";
import { ConversionFailure } from "@/server/conversion/conversion-failure";
import {
  createSanitizePlugin,
  SHAPE_ELEMENTS,
  type SanitizeReport,
} from "@/server/conversion/sanitize/svg-sanitizer";

export interface FinalizeOptions {
  /** Coordinate space of the traced SVG. */
  viewBoxWidth: number;
  viewBoxHeight: number;
  /** Display size, i.e. the original image dimensions. */
  width: number;
  height: number;
}

export interface FinalizedSvg {
  svg: string;
  shapeCount: number;
  report: SanitizeReport;
}

/** Sets the root `viewBox` and display size; counts shapes for validation. */
function createDimensionsPlugin(
  options: FinalizeOptions,
  counter: { shapes: number },
): CustomPlugin {
  return {
    name: "vectorforgeDimensions",
    // `fn` runs once per multipass iteration; count only the final pass.
    fn: () => {
      counter.shapes = 0;
      return {
        element: {
          enter(node: XastElement, parentNode) {
            if (node.name === "svg" && parentNode.type === "root") {
              node.attributes.viewBox = `0 0 ${options.viewBoxWidth} ${options.viewBoxHeight}`;
              node.attributes.width = String(options.width);
              node.attributes.height = String(options.height);
            }
            if (SHAPE_ELEMENTS.has(node.name)) counter.shapes++;
          },
        },
      };
    },
  };
}

/**
 * Validates, sanitises and optimises engine output.
 *
 * Fails with INVALID_OUTPUT if the document is not an SVG, or if no shapes
 * remain (for example, background removal left nothing to trace).
 */
export function finalizeSvg(rawSvg: string, options: FinalizeOptions): FinalizedSvg {
  if (!/<svg[\s>]/.test(rawSvg)) {
    throw new ConversionFailure("INVALID_OUTPUT", "The tracing engine did not produce an SVG.");
  }

  const report: SanitizeReport = { removedElements: new Map(), removedAttributes: 0 };
  const counter = { shapes: 0 };

  let svg: string;
  try {
    svg = optimize(rawSvg, {
      multipass: true,
      floatPrecision: 2,
      plugins: [
        createSanitizePlugin(report),
        "preset-default",
        // Runs last so the shape count reflects the optimised document.
        createDimensionsPlugin(options, counter),
      ],
    }).data;
  } catch {
    throw new ConversionFailure("INVALID_OUTPUT", "The traced SVG could not be parsed.");
  }

  if (counter.shapes === 0) {
    throw new ConversionFailure(
      "INVALID_OUTPUT",
      "No shapes were found. Try lowering the detail threshold or turning off background removal.",
    );
  }

  return { svg, shapeCount: counter.shapes, report };
}
