import "server-only";
import type { PreparedRaster } from "@/server/conversion/preprocess/prepare-raster";
import type {
  ConversionMode,
  ConversionOptions,
  DocumentInputFormat,
  InputFormat,
} from "@/types/conversion";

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
 * engines get the original file.
 */
export type EngineInput =
  | { kind: "raster"; raster: PreparedRaster }
  | { kind: "document"; path: string; format: DocumentInputFormat };

export interface EngineOutput {
  /** Raw SVG written by the engine, before sanitisation and optimisation. */
  svgPath: string;
}

/**
 * Contract implemented by every conversion engine (VTracer, Potrace,
 * Inkscape, native SVG import). The engine registry selects an engine via
 * `supports()` and must never fall back to an incompatible one silently.
 */
export interface ConversionEngine {
  /** Stable identifier persisted on conversion records, e.g. "vtracer". */
  id: string;

  /** `mode` is null for document imports, which have no conversion mode. */
  supports(inputFormat: InputFormat, mode: ConversionMode | null): boolean;

  convert(
    input: EngineInput,
    options: ConversionOptions | null,
    context: ConversionContext,
  ): Promise<EngineOutput>;
}
