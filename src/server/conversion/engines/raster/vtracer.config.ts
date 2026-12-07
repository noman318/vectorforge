import "server-only";
import { isMonochromeMode, type ConversionOptions } from "@/types/conversion";

/**
 * VTracer configuration, mirroring `Config` from `@neplex/vectorizer`.
 *
 * The package declares its enums as TypeScript-only `declare enum`s, which
 * are empty objects at runtime, so the numeric values are spelled out here.
 */
export interface VtracerConfig {
  /** 0 = colour, 1 = binary (black and white). */
  colorMode: 0 | 1;
  /** 0 = stacked layers, 1 = cutout. */
  hierarchical: 0 | 1;
  /** Discard patches smaller than this many pixels. */
  filterSpeckle: number;
  /** Significant bits per RGB channel (1–8). */
  colorPrecision: number;
  /** Colour difference between gradient layers. */
  layerDifference: number;
  /** 0 = none, 1 = polygon, 2 = spline. */
  mode: 0 | 1 | 2;
  /** Minimum angle (degrees) treated as a corner. Higher is smoother. */
  cornerThreshold: number;
  /** Subdivide-smooth until segments are shorter than this. */
  lengthThreshold: number;
  maxIterations: number;
  /** Minimum angle displacement (degrees) to splice a spline. */
  spliceThreshold: number;
  pathPrecision: number;
}

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * Maps VectorForge options (0–100 sliders) onto VTracer parameters.
 *
 * Colour count is not mapped here: preprocessing already quantised the
 * image to `colorCount` colours, so VTracer keeps full precision and a small
 * layer difference to preserve exactly those colours.
 */
export function buildVtracerConfig(options: ConversionOptions): VtracerConfig {
  const detail = options.detailLevel / 100;
  const smoothing = options.smoothing / 100;
  const simplification = (options.pathSimplification ?? 0) / 100;

  // Less detail and more simplification both drop small specks. VTracer
  // squares this value (it is a side length), so the range stays small:
  // detail 60 → 5 → patches under ~25 px² are dropped.
  const filterSpeckle = Math.round(lerp(10, 1, detail) + simplification * 6);

  return {
    colorMode: isMonochromeMode(options.mode) ? 1 : 0,
    hierarchical: 0,
    filterSpeckle: Math.max(1, filterSpeckle),
    colorPrecision: 8,
    layerDifference: 6,
    mode: 2,
    // Logos keep sharper corners at the same smoothing level.
    cornerThreshold: Math.round(lerp(30, 90, smoothing) * (options.mode === "logo" ? 0.75 : 1)),
    lengthThreshold: Number(lerp(3.5, 8, simplification).toFixed(2)),
    maxIterations: 10,
    spliceThreshold: 45,
    pathPrecision: 2,
  };
}
