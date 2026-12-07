import "server-only";
import { BmpFormatError, readBmpHeader } from "@/server/conversion/preprocess/bmp-header";

export interface DecodedImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, rows top to bottom. */
  data: Buffer;
}

interface ChannelMask {
  mask: number;
  shift: number;
  /** Maximum value after shifting, used to scale to 0..255. */
  max: number;
}

function toChannelMask(mask: number): ChannelMask {
  if (mask === 0) return { mask: 0, shift: 0, max: 0 };
  let shift = 0;
  while (((mask >>> shift) & 1) === 0) shift++;
  return { mask, shift, max: mask >>> shift };
}

function readChannel(value: number, channel: ChannelMask): number {
  if (channel.max === 0) return 0;
  return Math.round((((value & channel.mask) >>> channel.shift) * 255) / channel.max);
}

/**
 * Decodes an uncompressed or BI_BITFIELDS BMP into RGBA.
 *
 * Sharp's prebuilt libvips has no BMP loader, so BMP inputs go through this
 * decoder and are handed to Sharp as raw pixels. Headers are validated by
 * `readBmpHeader`, which also guarantees the pixel array is in bounds.
 */
export function decodeBmp(buffer: Buffer): DecodedImage {
  const header = readBmpHeader(buffer);
  const { width, height, bitsPerPixel, rowStride, pixelDataOffset, topDown } = header;
  const out = Buffer.alloc(width * height * 4);

  // Colour table for palette images: BGRX entries after the info header.
  let palette: Uint8Array | null = null;
  if (bitsPerPixel <= 8) {
    const entries = header.colorsUsed || 2 ** bitsPerPixel;
    const start = 14 + header.infoHeaderSize;
    if (start + entries * 4 > pixelDataOffset) {
      throw new BmpFormatError("BMP colour table is truncated.");
    }
    palette = buffer.subarray(start, start + entries * 4);
  }

  // Channel masks for 16/32-bit images. BI_RGB uses fixed layouts; BITFIELDS
  // stores the masks right after the 40-byte header (inside V4/V5 headers).
  let masks: { r: ChannelMask; g: ChannelMask; b: ChannelMask; a: ChannelMask } | null = null;
  if (bitsPerPixel === 16 || bitsPerPixel === 32) {
    if (header.compression === "bitfields") {
      if (pixelDataOffset < 66) {
        throw new BmpFormatError("BMP channel masks are missing.");
      }
      masks = {
        r: toChannelMask(buffer.readUInt32LE(54)),
        g: toChannelMask(buffer.readUInt32LE(58)),
        b: toChannelMask(buffer.readUInt32LE(62)),
        a: toChannelMask(header.infoHeaderSize >= 56 ? buffer.readUInt32LE(66) : 0),
      };
    } else if (bitsPerPixel === 16) {
      masks = {
        r: toChannelMask(0x7c00),
        g: toChannelMask(0x03e0),
        b: toChannelMask(0x001f),
        a: toChannelMask(0),
      };
    } else {
      masks = {
        r: toChannelMask(0x00ff0000),
        g: toChannelMask(0x0000ff00),
        b: toChannelMask(0x000000ff),
        // The 4th byte of BI_RGB 32-bit pixels is officially unused.
        a: toChannelMask(0),
      };
    }
  }

  let anyAlpha = false;
  for (let y = 0; y < height; y++) {
    const srcRow = pixelDataOffset + (topDown ? y : height - 1 - y) * rowStride;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;

      if (palette) {
        const bitOffset = x * bitsPerPixel;
        const byte = buffer[srcRow + (bitOffset >> 3)];
        const shift = 8 - bitsPerPixel - (bitOffset & 7);
        const index = (byte >> shift) & ((1 << bitsPerPixel) - 1);
        const p = index * 4;
        // Out-of-range indices render black rather than reading past the table.
        out[o] = palette[p + 2] ?? 0;
        out[o + 1] = palette[p + 1] ?? 0;
        out[o + 2] = palette[p] ?? 0;
        out[o + 3] = 255;
      } else if (bitsPerPixel === 24) {
        const p = srcRow + x * 3;
        out[o] = buffer[p + 2];
        out[o + 1] = buffer[p + 1];
        out[o + 2] = buffer[p];
        out[o + 3] = 255;
      } else if (masks) {
        const value =
          bitsPerPixel === 16
            ? buffer.readUInt16LE(srcRow + x * 2)
            : buffer.readUInt32LE(srcRow + x * 4);
        out[o] = readChannel(value, masks.r);
        out[o + 1] = readChannel(value, masks.g);
        out[o + 2] = readChannel(value, masks.b);
        if (masks.a.max > 0) {
          out[o + 3] = readChannel(value, masks.a);
          if (out[o + 3] !== 0) anyAlpha = true;
        } else {
          out[o + 3] = 255;
        }
      }
    }
  }

  // Many writers declare an alpha mask but leave it zero; treat that image
  // as opaque instead of fully transparent.
  if (masks && masks.a.max > 0 && !anyAlpha) {
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
  }

  return { width, height, data: out };
}
