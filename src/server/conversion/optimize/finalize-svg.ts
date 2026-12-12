import "server-only";
import { optimize, type CustomPlugin, type PluginConfig, type XastElement } from "svgo";
import { ConversionFailure } from "@/server/conversion/conversion-failure";
import { lengthToPx, parseViewBox } from "@/server/conversion/optimize/svg-dimensions";
import {
  assertNoEntityDeclarations,
  createSanitizePlugin,
  createSanitizeReport,
  SHAPE_ELEMENTS,
  UnsafeSvgError,
  type SanitizeReport,
} from "@/server/conversion/sanitize/svg-sanitizer";

/**
 * How to size the result:
 *
 *   traced    engine output in traced-pixel space, scaled back to the
 *             original image size with `viewBox`
 *   document  imported SVG/PDF/EPS/AI keeps its own size; units such as
 *             `mm` or `pt` are converted to px and a missing viewBox added
 */
export type FinalizeOptions =
  | { kind: "traced"; viewBoxWidth: number; viewBoxHeight: number; width: number; height: number }
  | { kind: "document" };

export interface FinalizedSvg {
  svg: string;
  /** Display size in px. */
  width: number;
  height: number;
  shapeCount: number;
  report: SanitizeReport;
}

const round = (value: number) => Number(value.toFixed(2));

/** Sets the root size and viewBox; counts shapes for validation. */
function createDimensionsPlugin(
  options: FinalizeOptions,
  result: { shapes: number; width: number | null; height: number | null },
): CustomPlugin {
  return {
    name: "vectorforgeDimensions",
    // `fn` runs once per multipass iteration; count only the final pass.
    fn: () => {
      result.shapes = 0;
      return {
        element: {
          enter(node: XastElement, parentNode) {
            if (SHAPE_ELEMENTS.has(node.name)) result.shapes++;
            if (node.name !== "svg" || parentNode.type !== "root") return;

            const attributes = node.attributes;
            if (options.kind === "traced") {
              attributes.viewBox = `0 0 ${options.viewBoxWidth} ${options.viewBoxHeight}`;
              result.width = options.width;
              result.height = options.height;
            } else {
              const viewBox = parseViewBox(attributes.viewBox);
              const width = lengthToPx(attributes.width) ?? viewBox?.[2] ?? null;
              const height = lengthToPx(attributes.height) ?? viewBox?.[3] ?? null;
              if (width === null || height === null) return;
              // Without a viewBox, user units are px, so the px size is the viewBox.
              if (!viewBox) attributes.viewBox = `0 0 ${round(width)} ${round(height)}`;
              result.width = round(width);
              result.height = round(height);
            }
            attributes.width = String(result.width);
            attributes.height = String(result.height);
          },
        },
      };
    },
  };
}

/**
 * Validates, sanitises and optimises engine output.
 *
 * Fails with INVALID_OUTPUT if the document is not an SVG, has no usable
 * size, or has no shapes left (background removal left nothing to trace, or
 * a document contained only embedded raster images).
 */
export function finalizeSvg(rawSvg: string, options: FinalizeOptions): FinalizedSvg {
  if (!/<svg[\s>]/.test(rawSvg)) {
    throw new ConversionFailure("INVALID_OUTPUT", "The engine did not produce an SVG.");
  }

  try {
    assertNoEntityDeclarations(rawSvg);
  } catch (error) {
    if (error instanceof UnsafeSvgError) throw new ConversionFailure("INVALID_OUTPUT", error.message);
    throw error;
  }

  const report = createSanitizeReport();
  const result = { shapes: 0, width: null as number | null, height: null as number | null };

  const plugins: PluginConfig[] = [
    // Imported SVGs (e.g. from Illustrator or Figma) often colour shapes
    // through <style> classes. Inline those rules first so the colours
    // survive the sanitiser, which removes <style> elements.
    ...(options.kind === "document"
      ? [{ name: "inlineStyles", params: { onlyMatchedOnce: false } } as PluginConfig]
      : []),
    createSanitizePlugin(report),
    "preset-default",
    // Runs last so the shape count reflects the optimised document.
    createDimensionsPlugin(options, result),
  ];

  let svg: string;
  try {
    svg = optimize(rawSvg, { multipass: true, floatPrecision: 2, plugins }).data;
  } catch {
    throw new ConversionFailure("INVALID_OUTPUT", "The SVG could not be parsed.");
  }

  if (result.width === null || result.height === null) {
    throw new ConversionFailure("INVALID_OUTPUT", "The document has no usable width and height.");
  }

  if (result.shapes === 0) {
    const images = report.removedElements.get("image") ?? 0;
    throw new ConversionFailure(
      "INVALID_OUTPUT",
      options.kind === "document" && images > 0
        ? "This document contains only embedded raster images, which cannot be imported as vectors. Convert the image itself instead."
        : options.kind === "document"
          ? "The document contains no vector shapes."
          : "No shapes were found. Try lowering the detail threshold or turning off background removal.",
    );
  }

  return { svg, width: result.width, height: result.height, shapeCount: result.shapes, report };
}

/** Elements whose removal is a security event worth telling the user about. */
const UNSAFE_ELEMENTS = new Set([
  "script",
  "foreignObject",
  "iframe",
  "object",
  "embed",
  "handler",
  "set",
  "animate",
  "animateTransform",
  "animateMotion",
]);

/** User-facing notes about content removed while importing a document. */
export function describeImportWarnings(report: SanitizeReport): string[] {
  const warnings: string[] = [];
  const images = report.removedElements.get("image") ?? 0;
  if (images > 0) {
    warnings.push(
      `${images} embedded raster image${images === 1 ? " was" : "s were"} removed. VectorForge keeps vector content only; convert the image separately if you need it.`,
    );
  }

  let unsafe = 0;
  for (const [name, count] of report.removedElements) if (UNSAFE_ELEMENTS.has(name)) unsafe += count;
  if (unsafe > 0 || report.removedHandlers > 0) {
    warnings.push("Scripts, event handlers or animations were removed for security.");
  }
  if (report.removedExternalRefs > 0) {
    warnings.push("Links to external files were removed.");
  }
  if ((report.removedElements.get("style") ?? 0) > 0) {
    warnings.push("Some CSS rules could not be applied and were removed; colours may differ.");
  }
  if ((report.removedElements.get("filter") ?? 0) > 0) {
    warnings.push("Filter effects such as blurs and shadows are not supported and were removed.");
  }
  return warnings;
}
