import "server-only";
import type { PreparedRaster } from "@/server/conversion/preprocess/prepare-raster";
import type { ConversionMode, ConversionOptions } from "@/types/conversion";

export interface ConversionContext {
  /**
   * Private scratch directory for this job. Engines write intermediate and
   * output files here; the worker deletes it when the job ends.
   */
  workspaceDir: string;
  /** Aborted on cancellation or timeout. Engines must stop promptly. */
  signal: AbortSignal;
}

/**
 * What an engine receives. Raster engines get preprocessed pixels; document
 * engines (Inkscape, Phase 6) will get the original file.
 */
export type EngineInput = { kind: "raster"; raster: PreparedRaster };

export interface EngineOutput {
  /** Raw SVG written by the engine, before sanitisation and optimisation. */
  svgPath: string;
  /** Coordinate space of the SVG (the traced pixel dimensions). */
  width: number;
  height: number;
}

/**
 * Contract implemented by every conversion engine (VTracer, Potrace,
 * Inkscape, native SVG import). The engine registry selects an engine via
 * `supports()` and must never fall back to an incompatible one silently.
 */
export interface ConversionEngine {
  /** Stable identifier persisted on conversion records, e.g. "vtracer". */
  id: string;

  supports(inputFormat: string, mode: ConversionMode): boolean;

  convert(
    input: EngineInput,
    options: ConversionOptions,
    context: ConversionContext,
  ): Promise<EngineOutput>;
}
