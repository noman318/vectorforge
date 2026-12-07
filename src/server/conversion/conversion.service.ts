import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ConversionFailure } from "@/server/conversion/conversion-failure";
import { selectEngine } from "@/server/conversion/engines/registry";
import { finalizeSvg } from "@/server/conversion/optimize/finalize-svg";
import { prepareRaster } from "@/server/conversion/preprocess/prepare-raster";
import type { ConversionMode, ConversionOptions, ConversionResult } from "@/types/conversion";

export interface PipelineInput {
  inputPath: string;
  inputFormat: string;
  options: ConversionOptions;
  workspaceDir: string;
  signal: AbortSignal;
  /** Called once tracing is done and post-processing begins. */
  onOptimizing: () => Promise<void>;
}

export interface PipelineOutput {
  engineId: string;
  result: ConversionResult;
}

const MODE_LABELS: Record<ConversionMode, string> = {
  bw: "monochrome",
  color: "colour",
  logo: "logo",
  illustration: "illustration",
  sketch: "sketch",
  photograph: "photograph",
};

/**
 * Runs one conversion:
 *   engine selection → Sharp preprocessing → tracing →
 *   validation → sanitisation → SVGO optimisation → output file
 */
export async function runConversionPipeline(input: PipelineInput): Promise<PipelineOutput> {
  const { options, signal, workspaceDir } = input;
  const startedAt = Date.now();

  const engine = selectEngine(input.inputFormat, options.mode);
  if (!engine) {
    throw new ConversionFailure(
      "ENGINE_UNAVAILABLE",
      `No conversion engine supports ${input.inputFormat.toUpperCase()} images in ${MODE_LABELS[options.mode]} mode.`,
    );
  }

  const raster = await prepareRaster({
    inputPath: input.inputPath,
    inputFormat: input.inputFormat,
    options,
    workspaceDir,
    signal,
  });

  const traced = await engine.convert({ kind: "raster", raster }, options, {
    workspaceDir,
    signal,
  });

  signal.throwIfAborted();
  await input.onOptimizing();

  const { svg } = finalizeSvg(await readFile(traced.svgPath, "utf8"), {
    viewBoxWidth: traced.width,
    viewBoxHeight: traced.height,
    width: raster.originalWidth,
    height: raster.originalHeight,
  });

  const outputPath = path.join(workspaceDir, "output.svg");
  await writeFile(outputPath, svg);

  return {
    engineId: engine.id,
    result: {
      outputPath,
      format: "svg",
      width: raster.originalWidth,
      height: raster.originalHeight,
      processingTimeMs: Date.now() - startedAt,
    },
  };
}
