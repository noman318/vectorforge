import "server-only";
import { ConversionFailure } from "@/server/conversion/conversion-failure";
import { selectEngine } from "@/server/conversion/engines/registry";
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
 * Runs one conversion: engine selection → tracing → post-processing.
 *
 * Post-processing (SVG validation, sanitisation, SVGO) is added in Phase 3
 * together with the first engine.
 */
export async function runConversionPipeline(input: PipelineInput): Promise<PipelineOutput> {
  const engine = selectEngine(input.inputFormat, input.options.mode);
  if (!engine) {
    throw new ConversionFailure(
      "ENGINE_UNAVAILABLE",
      `No conversion engine is installed for ${input.inputFormat.toUpperCase()} images in ${MODE_LABELS[input.options.mode]} mode yet.`,
    );
  }

  const result = await engine.convert(input.inputPath, input.options, {
    workspaceDir: input.workspaceDir,
    signal: input.signal,
  });

  input.signal.throwIfAborted();
  await input.onOptimizing();

  return { engineId: engine.id, result };
}
