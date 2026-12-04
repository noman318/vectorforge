import { describe, expect, it } from "vitest";
import { detectRasterFormat } from "@/server/validation/file-signature";

const bytes = (...values: number[]) => Uint8Array.from(values);

describe("detectRasterFormat", () => {
  it("detects PNG", () => {
    expect(detectRasterFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("png");
  });

  it("detects JPEG", () => {
    expect(detectRasterFormat(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
  });

  it("detects WebP only with both RIFF and WEBP markers", () => {
    const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")]);
    expect(detectRasterFormat(webp)).toBe("webp");

    const wav = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVE")]);
    expect(detectRasterFormat(wav)).toBeNull();
  });

  it("detects BMP", () => {
    expect(detectRasterFormat(Buffer.from("BM\0\0"))).toBe("bmp");
  });

  it("rejects other content regardless of claimed extension", () => {
    expect(detectRasterFormat(Buffer.from("<svg xmlns="))).toBeNull();
    expect(detectRasterFormat(Buffer.from("%PDF-1.7"))).toBeNull();
    expect(detectRasterFormat(bytes())).toBeNull();
    expect(detectRasterFormat(bytes(0x89, 0x50))).toBeNull();
  });
});
