import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ConversionFailure } from "@/server/conversion/conversion-failure";
import { selectEngine } from "@/server/conversion/engines/registry";
import {
  describeImportWarnings,
  finalizeSvg,
  type FinalizeOptions,
} from "@/server/conversion/optimize/finalize-svg";
import { prepareRaster } from "@/server/conversion/preprocess/prepare-raster";
import {
  isDocumentFormat,
  type ConversionMode,
  type ConversionOptions,
  type ConversionResult,
  type InputFormat,
} from "@/types/conversion";

export interface PipelineInput {
  inputPath: string;
  inputFormat: InputFormat;
  /** Required for raster images; null for document imports. */
  options: ConversionOptions | null;
  workspaceDir: string;
  signal: AbortSignal;
  /** Called once the engine is done and post-processing begins. */
  onOptimizing: () => Promise<void>;
}

export interface PipelineOutput {
  engineId: string;
  result: ConversionResult;
  /** Non-fatal notes for the user, e.g. removed embedded images. */
  warnings: string[];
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
 * Runs one conversion.
 *
 *   raster:    Sharp preprocessing → tracing engine
 *   document:  import engine (SVG passthrough, or Inkscape for PDF/EPS/AI)
 *
 * then, for both: validation → sanitisation → SVGO optimisation → output file.
 */
export async function runConversionPipeline(input: PipelineInput): Promise<PipelineOutput> {
  const { options, signal, workspaceDir, inputFormat } = input;
  const startedAt = Date.now();
  const isDocument = isDocumentFormat(inputFormat);

  if (!isDocument && !options) {
    throw new ConversionFailure("INVALID_OUTPUT", "Conversion options are missing for this image.");
  }

  const engine = selectEngine(inputFormat, isDocument ? null : (options?.mode ?? null));
  if (!engine) {
    throw new ConversionFailure(
      "ENGINE_UNAVAILABLE",
      isDocument
        ? `No import engine supports ${inputFormat.toUpperCase()} documents.`
        : `No conversion engine supports ${inputFormat.toUpperCase()} images in ${MODE_LABELS[options!.mode]} mode.`,
    );
  }

  let finalizeOptions: FinalizeOptions;
  let svgPath: string;
  if (isDocument) {
    ({ svgPath } = await engine.convert(
      { kind: "document", path: input.inputPath, format: inputFormat },
      null,
      { workspaceDir, signal },
    ));
    finalizeOptions = { kind: "document" };
  } else {
    const raster = await prepareRaster({
      inputPath: input.inputPath,
      inputFormat,
      options: options!,
      workspaceDir,
      signal,
    });
    ({ svgPath } = await engine.convert({ kind: "raster", raster }, options, { workspaceDir, signal }));
    finalizeOptions = {
      kind: "traced",
      viewBoxWidth: raster.width,
      viewBoxHeight: raster.height,
      width: raster.originalWidth,
      height: raster.originalHeight,
    };
  }

  signal.throwIfAborted();
  await input.onOptimizing();

  const finalized = finalizeSvg(await readFile(svgPath, "utf8"), finalizeOptions);

  const outputPath = path.join(workspaceDir, "output.svg");
  await writeFile(outputPath, finalized.svg);

  return {
    engineId: engine.id,
    result: {
      outputPath,
      format: "svg",
      width: Math.round(finalized.width),
      height: Math.round(finalized.height),
      processingTimeMs: Date.now() - startedAt,
    },
    warnings: isDocument ? describeImportWarnings(finalized.report) : [],
  };
}
