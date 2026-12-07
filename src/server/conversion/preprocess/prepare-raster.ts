import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Sharp } from "sharp";
import { TRACE_LIMITS, UPLOAD_LIMITS } from "@/lib/config/limits";
import { decodeBmp } from "@/server/conversion/preprocess/bmp-decoder";
import { removeBackground } from "@/server/conversion/preprocess/remove-background";
import { isMonochromeMode, type ConversionOptions } from "@/types/conversion";

/** Raw RGBA pixels ready for a raster tracing engine. */
export interface PreparedRaster {
  /** Raw RGBA file (4 bytes per pixel, no header) in the job workspace. */
  path: string;
  /** Traced dimensions, after downscaling to the tracing budget. */
  width: number;
  height: number;
  /** Source dimensions after EXIF orientation; the SVG is scaled back to these. */
  originalWidth: number;
  originalHeight: number;
}

/** Maps the 0–100 noise reduction option to a median filter size. */
function medianSize(noiseReduction: number | undefined): number | null {
  if (!noiseReduction) return null;
  if (noiseReduction <= 33) return 3;
  if (noiseReduction <= 66) return 5;
  return 7;
}

async function load(inputPath: string, inputFormat: string) {
  if (inputFormat === "bmp") {
    const decoded = decodeBmp(await readFile(inputPath));
    return {
      image: sharp(decoded.data, {
        raw: { width: decoded.width, height: decoded.height, channels: 4 },
      }),
      width: decoded.width,
      height: decoded.height,
    };
  }

  const limitInputPixels = UPLOAD_LIMITS.maxWidthPx * UPLOAD_LIMITS.maxHeightPx;
  const meta = await sharp(inputPath, { limitInputPixels }).metadata();
  // EXIF orientations 5–8 rotate by 90°, swapping width and height.
  const rotated = (meta.orientation ?? 1) >= 5;
  return {
    image: sharp(inputPath, { limitInputPixels }).autoOrient(),
    width: rotated ? meta.height : meta.width,
    height: rotated ? meta.width : meta.height,
  };
}

/**
 * Turns an uploaded image into the raw pixels a tracing engine consumes.
 *
 *   decode → orient → downscale to budget → denoise →
 *     monochrome: flatten on white, threshold
 *     colour:     background removal, palette quantisation to `colorCount`
 *
 * Quantising here (libimagequant via Sharp) makes `colorCount` an exact upper
 * bound on output colours rather than a hint to the tracer.
 */
export async function prepareRaster(input: {
  inputPath: string;
  inputFormat: string;
  options: ConversionOptions;
  workspaceDir: string;
  signal: AbortSignal;
}): Promise<PreparedRaster> {
  const { options, signal } = input;
  const source = await load(input.inputPath, input.inputFormat);
  signal.throwIfAborted();

  const budget =
    options.mode === "photograph" ? TRACE_LIMITS.photographMaxPixels : TRACE_LIMITS.maxPixels;
  const scale = Math.min(1, Math.sqrt(budget / (source.width * source.height)));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));

  let image: Sharp = source.image;
  if (scale < 1) image = image.resize(width, height, { fit: "fill" });

  const median = medianSize(options.noiseReduction);
  if (median) image = image.median(median);

  let pixels: Buffer;
  if (isMonochromeMode(options.mode)) {
    // Transparent areas count as background (white), not ink.
    const grey = await image
      .flatten({ background: "#ffffff" })
      .greyscale()
      .threshold(options.threshold ?? 128)
      .raw()
      .toBuffer();
    // threshold() yields a single channel and Sharp's fixed pipeline order
    // will not expand it, so build opaque RGBA here.
    pixels = Buffer.alloc(width * height * 4, 255);
    for (let i = 0; i < grey.length; i++) {
      pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = grey[i];
    }
  } else {
    pixels = await image.ensureAlpha().raw().toBuffer();
    signal.throwIfAborted();

    if (options.removeBackground) removeBackground(pixels, width, height);

    const quantised = await sharp(pixels, { raw: { width, height, channels: 4 } })
      .png({ palette: true, colours: options.colorCount, dither: 0 })
      .toBuffer();
    pixels = await sharp(quantised).ensureAlpha().raw().toBuffer();
  }
  signal.throwIfAborted();

  if (pixels.length !== width * height * 4) {
    throw new Error(`Preprocessing produced ${pixels.length} bytes for ${width}×${height} RGBA.`);
  }

  const rawPath = path.join(input.workspaceDir, "prepared.rgba");
  await writeFile(rawPath, pixels);

  return {
    path: rawPath,
    width,
    height,
    originalWidth: source.width,
    originalHeight: source.height,
  };
}
