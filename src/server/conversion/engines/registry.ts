import "server-only";
import type { ConversionEngine } from "@/server/conversion/engines/interfaces/conversion-engine";
import type { ConversionMode } from "@/types/conversion";

/**
 * Registered engines in priority order. Empty until Phase 3 adds VTracer
 * (and Potrace behind a flag); until then every job fails honestly with
 * ENGINE_UNAVAILABLE rather than producing fake output.
 */
const ENGINES: readonly ConversionEngine[] = [];

/** Returns the first engine that supports the input, or null. Never guesses. */
export function selectEngine(
  inputFormat: string,
  mode: ConversionMode,
): ConversionEngine | null {
  return ENGINES.find((engine) => engine.supports(inputFormat, mode)) ?? null;
}
