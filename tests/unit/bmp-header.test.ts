import { describe, expect, it } from "vitest";
import { BmpFormatError, readBmpHeader } from "@/server/conversion/preprocess/bmp-header";
import { createBmp } from "./helpers/bmp";

describe("readBmpHeader", () => {
  it("reads a bottom-up 24-bit BMP", () => {
    const header = readBmpHeader(createBmp({ width: 3, height: 2 }));
    expect(header).toMatchObject({
      width: 3,
      height: 2,
      bitsPerPixel: 24,
      topDown: false,
      compression: "none",
      rowStride: 12, // 9 bytes padded to 12
    });
  });

  it("reads a top-down BMP", () => {
    const header = readBmpHeader(createBmp({ width: 4, height: 5, topDown: true }));
    expect(header.height).toBe(5);
    expect(header.topDown).toBe(true);
  });

  it("reads palette and 32-bit bitfield variants", () => {
    expect(readBmpHeader(createBmp({ width: 10, height: 10, bitsPerPixel: 8 })).bitsPerPixel).toBe(8);
    expect(readBmpHeader(createBmp({ width: 10, height: 10, bitsPerPixel: 1 })).rowStride).toBe(4);
    expect(
      readBmpHeader(createBmp({ width: 2, height: 2, bitsPerPixel: 32, compression: 3 })).compression,
    ).toBe("bitfields");
  });

  it("rejects truncated pixel data", () => {
    expect(() => readBmpHeader(createBmp({ width: 8, height: 8, truncateBy: 1 }))).toThrow(
      BmpFormatError,
    );
  });

  it("rejects RLE compression", () => {
    expect(() =>
      readBmpHeader(createBmp({ width: 8, height: 8, bitsPerPixel: 8, compression: 1 })),
    ).toThrow(/compression/);
  });

  it("rejects invalid dimensions and bit depths", () => {
    expect(() => readBmpHeader(createBmp({ width: 0, height: 1 }))).toThrow(BmpFormatError);
    expect(() => readBmpHeader(createBmp({ width: 1, height: 1, bitsPerPixel: 12 }))).toThrow(
      /bit depth/,
    );
  });

  it("rejects files too small to hold a header", () => {
    expect(() => readBmpHeader(Buffer.from("BM"))).toThrow(BmpFormatError);
  });
});
