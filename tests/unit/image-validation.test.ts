import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { validateRasterImage } from "@/server/validation/image-validation";
import { createBmp } from "./helpers/bmp";

function solidImage(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 35, g: 107, b: 91 } },
  });
}

describe("validateRasterImage", () => {
  it.each([
    ["png", () => solidImage(40, 30).png().toBuffer()],
    ["jpeg", () => solidImage(40, 30).jpeg().toBuffer()],
    ["webp", () => solidImage(40, 30).webp().toBuffer()],
  ] as const)("accepts a valid %s image and reads its dimensions", async (format, make) => {
    const result = await validateRasterImage(await make());
    expect(result).toEqual({ ok: true, format, width: 40, height: 30 });
  });

  it("accepts a valid BMP without Sharp", async () => {
    const result = await validateRasterImage(createBmp({ width: 12, height: 7 }));
    expect(result).toEqual({ ok: true, format: "bmp", width: 12, height: 7 });
  });

  it("rejects empty files", async () => {
    expect(await validateRasterImage(Buffer.alloc(0))).toMatchObject({ ok: false, code: "FILE_EMPTY" });
  });

  it("rejects files over the size limit before inspecting them", async () => {
    const result = await validateRasterImage(Buffer.alloc(UPLOAD_LIMITS.maxFileSizeBytes + 1));
    expect(result).toMatchObject({ ok: false, code: "FILE_TOO_LARGE" });
  });

  it("rejects unsupported formats", async () => {
    const gif = await solidImage(4, 4).gif().toBuffer();
    expect(await validateRasterImage(gif)).toMatchObject({ ok: false, code: "UNSUPPORTED_FORMAT" });
    expect(await validateRasterImage(Buffer.from("<svg/>"))).toMatchObject({
      ok: false,
      code: "UNSUPPORTED_FORMAT",
    });
  });

  it("rejects images over the dimension limit", async () => {
    const wide = await solidImage(UPLOAD_LIMITS.maxWidthPx + 1, 1).png().toBuffer();
    expect(await validateRasterImage(wide)).toMatchObject({
      ok: false,
      code: "DIMENSIONS_TOO_LARGE",
    });

    const bmp = createBmp({ width: 1, height: UPLOAD_LIMITS.maxHeightPx + 1, bitsPerPixel: 1 });
    expect(await validateRasterImage(bmp)).toMatchObject({
      ok: false,
      code: "DIMENSIONS_TOO_LARGE",
    });
  });

  it("rejects truncated images", async () => {
    const png = await solidImage(200, 200).png({ compressionLevel: 0 }).toBuffer();
    const truncated = png.subarray(0, Math.floor(png.length / 2));
    expect(await validateRasterImage(truncated)).toMatchObject({ ok: false, code: "CORRUPT_IMAGE" });
  });

  it("rejects corrupt BMPs", async () => {
    const bmp = createBmp({ width: 10, height: 10, truncateBy: 20 });
    expect(await validateRasterImage(bmp)).toMatchObject({ ok: false, code: "CORRUPT_IMAGE" });
  });
});
