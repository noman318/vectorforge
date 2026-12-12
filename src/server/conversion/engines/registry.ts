import "server-only";
import type { ConversionEngine } from "@/server/conversion/engines/interfaces/conversion-engine";
import { vtracerEngine } from "@/server/conversion/engines/raster/vtracer.engine";
import { inkscapeEngine } from "@/server/conversion/engines/documents/inkscape.engine";
import { svgImportEngine } from "@/server/conversion/engines/documents/svg-import.engine";
import type { ConversionMode, InputFormat } from "@/types/conversion";

/**
 * Registered engines in priority order.
 *
 * Monochrome modes also use VTracer (binary mode). Potrace is not registered:
 * it is GPL-licensed and needs a licensing review before it can ship.
 */
const ENGINES: readonly ConversionEngine[] = [vtracerEngine, svgImportEngine, inkscapeEngine];

/** Returns the first engine that supports the input, or null. Never guesses. */
export function selectEngine(
  inputFormat: InputFormat,
  mode: ConversionMode | null,
): ConversionEngine | null {
  return ENGINES.find((engine) => engine.supports(inputFormat, mode)) ?? null;
}
