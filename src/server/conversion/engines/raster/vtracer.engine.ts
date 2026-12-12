import "server-only";
import path from "node:path";
import type { ConversionEngine } from "@/server/conversion/engines/interfaces/conversion-engine";
import { runVtracer } from "@/server/conversion/engines/raster/vtracer-process";
import { buildVtracerConfig } from "@/server/conversion/engines/raster/vtracer.config";
import { CONVERSION_MODES, RASTER_INPUT_FORMATS } from "@/types/conversion";

/**
 * VTracer (visioncortex) via the `@neplex/vectorizer` native binding.
 * Verified on Windows x64 and Linux x64 (glibc and musl).
 *
 * Handles every raster mode: colour modes use VTracer's colour clustering,
 * monochrome modes its binary mode on a thresholded image.
 */
export const vtracerEngine: ConversionEngine = {
  id: "vtracer",

  supports(inputFormat, mode) {
    return (
      (RASTER_INPUT_FORMATS as readonly string[]).includes(inputFormat) &&
      mode !== null &&
      CONVERSION_MODES.includes(mode)
    );
  },

  async convert(input, options, context) {
    if (input.kind !== "raster" || !options) {
      throw new Error("VTracer only converts preprocessed raster input.");
    }
    const { raster } = input;
    const svgPath = path.join(context.workspaceDir, "traced.svg");

    await runVtracer({
      rawPath: raster.path,
      width: raster.width,
      height: raster.height,
      config: buildVtracerConfig(options),
      outPath: svgPath,
      signal: context.signal,
    });

    return { svgPath };
  },
};
