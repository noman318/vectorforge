import { OPTION_RANGES } from "@/lib/config/limits";
import {
  isMonochromeMode,
  type ConversionMode,
  type ConversionOptions,
} from "@/types/conversion";

export interface ConversionPreset {
  label: string;
  description: string;
  options: ConversionOptions;
}

/**
 * Starting options for each mode, tuned against VTracer output. Every
 * optional field is set so the advanced settings always show a value.
 */
export const CONVERSION_PRESETS: Record<ConversionMode, ConversionPreset> = {
  logo: {
    label: "Logo",
    description: "Flat colours and crisp edges",
    options: {
      mode: "logo",
      colorCount: 8,
      detailLevel: 60,
      smoothing: 60,
      pathSimplification: 20,
      noiseReduction: 0,
      removeBackground: false,
    },
  },
  color: {
    label: "Colour",
    description: "General multi-colour tracing",
    options: {
      mode: "color",
      colorCount: 16,
      detailLevel: 60,
      smoothing: 50,
      pathSimplification: 10,
      noiseReduction: 0,
      removeBackground: false,
    },
  },
  illustration: {
    label: "Illustration",
    description: "Detailed artwork with many colours",
    options: {
      mode: "illustration",
      colorCount: 32,
      detailLevel: 80,
      smoothing: 40,
      pathSimplification: 0,
      noiseReduction: 0,
      removeBackground: false,
    },
  },
  bw: {
    label: "Monochrome",
    description: "Black and white tracing",
    options: {
      mode: "bw",
      colorCount: 2,
      threshold: 128,
      detailLevel: 60,
      smoothing: 60,
      pathSimplification: 10,
      noiseReduction: 0,
      removeBackground: false,
    },
  },
  sketch: {
    label: "Sketch",
    description: "Line art and drawings",
    options: {
      mode: "sketch",
      colorCount: 2,
      threshold: 170,
      detailLevel: 75,
      smoothing: 50,
      pathSimplification: 0,
      noiseReduction: 30,
      removeBackground: false,
    },
  },
  photograph: {
    label: "Photograph",
    description: "Artistic approximation, not pixel-exact",
    options: {
      mode: "photograph",
      colorCount: 32,
      detailLevel: 50,
      smoothing: 40,
      pathSimplification: 20,
      noiseReduction: 50,
      removeBackground: false,
    },
  },
};

/** Display order for the mode picker. */
export const PRESET_ORDER: readonly ConversionMode[] = [
  "logo",
  "color",
  "illustration",
  "bw",
  "sketch",
  "photograph",
];

export type NumericOptionKey =
  | "colorCount"
  | "threshold"
  | "detailLevel"
  | "smoothing"
  | "pathSimplification"
  | "noiseReduction";

export interface NumericControl {
  key: NumericOptionKey;
  label: string;
  hint: string;
  min: number;
  max: number;
}

const CONTROLS: Record<NumericOptionKey, NumericControl> = {
  colorCount: {
    key: "colorCount",
    label: "Colours",
    hint: "Maximum number of colours in the output",
    ...OPTION_RANGES.colorCount,
  },
  threshold: {
    key: "threshold",
    label: "Threshold",
    hint: "Pixels darker than this become black",
    ...OPTION_RANGES.threshold,
  },
  detailLevel: {
    key: "detailLevel",
    label: "Detail",
    hint: "Higher keeps smaller shapes",
    ...OPTION_RANGES.detailLevel,
  },
  smoothing: {
    key: "smoothing",
    label: "Smoothing",
    hint: "Higher rounds corners into curves",
    ...OPTION_RANGES.smoothing,
  },
  pathSimplification: {
    key: "pathSimplification",
    label: "Simplification",
    hint: "Higher produces fewer, simpler paths",
    ...OPTION_RANGES.pathSimplification,
  },
  noiseReduction: {
    key: "noiseReduction",
    label: "Noise reduction",
    hint: "Smooths grain and JPEG artefacts before tracing",
    ...OPTION_RANGES.noiseReduction,
  },
};

/**
 * Advanced controls relevant to a mode. Monochrome modes use a threshold
 * instead of a colour count and have no background to remove (only dark
 * pixels are traced).
 */
export function controlsForMode(mode: ConversionMode): {
  numeric: readonly NumericControl[];
  removeBackground: boolean;
} {
  const shared = [
    CONTROLS.detailLevel,
    CONTROLS.smoothing,
    CONTROLS.pathSimplification,
    CONTROLS.noiseReduction,
  ];
  return isMonochromeMode(mode)
    ? { numeric: [CONTROLS.threshold, ...shared], removeBackground: false }
    : { numeric: [CONTROLS.colorCount, ...shared], removeBackground: true };
}
