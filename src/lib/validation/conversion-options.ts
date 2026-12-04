import { z } from "zod";
import { OPTION_RANGES } from "@/lib/config/limits";
import { CONVERSION_MODES, type ConversionOptions } from "@/types/conversion";

function rangedInt({ min, max }: { min: number; max: number }) {
  return z.number().int().min(min).max(max);
}

export const conversionOptionsSchema = z.object({
  mode: z.enum(CONVERSION_MODES),
  detailLevel: rangedInt(OPTION_RANGES.detailLevel),
  colorCount: rangedInt(OPTION_RANGES.colorCount),
  smoothing: rangedInt(OPTION_RANGES.smoothing),
  threshold: rangedInt(OPTION_RANGES.threshold).optional(),
  noiseReduction: rangedInt(OPTION_RANGES.noiseReduction).optional(),
  pathSimplification: rangedInt(OPTION_RANGES.pathSimplification).optional(),
  removeBackground: z.boolean(),
}) satisfies z.ZodType<ConversionOptions>;

/** Parses untrusted input into validated conversion options. */
export function parseConversionOptions(input: unknown) {
  return conversionOptionsSchema.safeParse(input);
}
