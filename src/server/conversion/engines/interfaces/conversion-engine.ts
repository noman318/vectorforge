import "server-only";
import type {
  ConversionMode,
  ConversionOptions,
  ConversionResult,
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
 * Contract implemented by every conversion engine (VTracer, Potrace,
 * Inkscape, native SVG import). The engine registry selects an engine via
 * `supports()` and must never fall back to an incompatible one silently.
 */
export interface ConversionEngine {
  /** Stable identifier persisted on conversion records, e.g. "vtracer". */
  id: string;

  supports(inputFormat: string, mode: ConversionMode): boolean;

  convert(
    inputPath: string,
    options: ConversionOptions,
    context: ConversionContext,
  ): Promise<ConversionResult>;
}
