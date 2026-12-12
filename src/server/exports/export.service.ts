import "server-only";
import sharp from "sharp";
import { optimize } from "svgo";
import { EXPORT_LIMITS } from "@/lib/config/limits";
import type { ExportFormat } from "@/types/export";

export interface ExportFile {
  data: Buffer;
  contentType: string;
  extension: string;
}

export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExportError";
  }
}

/** Default DPI librsvg uses, at which 1 SVG px renders as 1 image px. */
const BASE_DENSITY = 72;

function minify(svg: string): string {
  return optimize(svg, {
    multipass: true,
    floatPrecision: 1,
    plugins: ["preset-default"],
  }).data;
}

async function renderPng(svg: string, requestedWidth: number | undefined): Promise<Buffer> {
  const input = Buffer.from(svg);
  let meta;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new ExportError("The SVG could not be rendered.");
  }
  const width = meta.width;
  const height = meta.height;
  if (!width || !height) throw new ExportError("The SVG has no usable dimensions.");

  // Fit within the PNG edge limit, keeping the aspect ratio.
  const maxEdge = EXPORT_LIMITS.maxPngEdgePx;
  const target = Math.max(1, Math.round(requestedWidth ?? width));
  const scale = Math.min(target / width, maxEdge / width, maxEdge / height);
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));

  // Rasterise at the target resolution rather than upscaling a small render.
  return sharp(input, { density: BASE_DENSITY * scale })
    .resize(outWidth, outHeight, { fit: "fill" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Produces an export from sanitised SVG markup. Callers must sanitise
 * untrusted markup first (see `sanitizeSvgMarkup`): librsvg would otherwise
 * resolve external references while rendering PNGs.
 */
export async function createExport(input: {
  svg: string;
  format: ExportFormat;
  pngWidth?: number;
}): Promise<ExportFile> {
  switch (input.format) {
    case "svg":
      return { data: Buffer.from(input.svg), contentType: "image/svg+xml; charset=utf-8", extension: "svg" };
    case "svg-min":
      return {
        data: Buffer.from(minify(input.svg)),
        contentType: "image/svg+xml; charset=utf-8",
        extension: "svg",
      };
    case "png":
      return {
        data: await renderPng(input.svg, input.pngWidth),
        contentType: "image/png",
        extension: "png",
      };
  }
}
