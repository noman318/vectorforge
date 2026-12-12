import "server-only";
import type { ConversionEngine } from "@/server/conversion/engines/interfaces/conversion-engine";

/**
 * Native SVG import. No conversion happens here: the uploaded SVG goes
 * straight to the shared post-processing (validation, sanitisation, SVGO),
 * which is where all security checks run.
 */
export const svgImportEngine: ConversionEngine = {
  id: "svg-import",

  supports(inputFormat) {
    return inputFormat === "svg";
  },

  async convert(input) {
    if (input.kind !== "document" || input.format !== "svg") {
      throw new Error("The SVG importer only accepts SVG documents.");
    }
    return { svgPath: input.path };
  },
};
