import type { ConversionMode, ConversionOptions } from "@/types/conversion";

export interface ConversionPreset {
  label: string;
  description: string;
  options: ConversionOptions;
}

/**
 * Starting options for each mode. Values are initial defaults and will be
 * tuned against real engine output in Phase 3.
 */
export const CONVERSION_PRESETS: Record<ConversionMode, ConversionPreset> = {
  logo: {
    label: "Logo",
    description: "Flat colours and crisp edges",
    options: { mode: "logo", detailLevel: 50, colorCount: 8, smoothing: 70, removeBackground: false },
  },
  color: {
    label: "Colour",
    description: "General multi-colour tracing",
    options: { mode: "color", detailLevel: 60, colorCount: 16, smoothing: 50, removeBackground: false },
  },
  illustration: {
    label: "Illustration",
    description: "Detailed artwork with many colours",
    options: {
      mode: "illustration",
      detailLevel: 80,
      colorCount: 32,
      smoothing: 40,
      removeBackground: false,
    },
  },
  bw: {
    label: "Monochrome",
    description: "Black and white tracing",
    options: {
      mode: "bw",
      detailLevel: 60,
      colorCount: 2,
      smoothing: 60,
      threshold: 128,
      removeBackground: false,
    },
  },
  sketch: {
    label: "Sketch",
    description: "Line art and drawings",
    options: {
      mode: "sketch",
      detailLevel: 70,
      colorCount: 2,
      smoothing: 50,
      threshold: 160,
      removeBackground: false,
    },
  },
  photograph: {
    label: "Photograph",
    description: "Artistic approximation, not pixel-exact",
    options: {
      mode: "photograph",
      detailLevel: 70,
      colorCount: 48,
      smoothing: 30,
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
