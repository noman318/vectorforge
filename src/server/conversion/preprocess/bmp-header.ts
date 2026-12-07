import "server-only";

/**
 * Minimal BMP header reader.
 *
 * Sharp's prebuilt libvips has no BMP loader, so BMP files are validated here.
 * Only header fields and the pixel array bounds are checked; full pixel
 * decoding happens during preprocessing in the worker.
 */

export class BmpFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BmpFormatError";
  }
}

export interface BmpHeader {
  width: number;
  height: number;
  bitsPerPixel: 1 | 4 | 8 | 16 | 24 | 32;
  /** True when rows are stored top-to-bottom (negative height in the file). */
  topDown: boolean;
  compression: "none" | "bitfields";
  pixelDataOffset: number;
  /** Bytes per row including padding to a 4-byte boundary. */
  rowStride: number;
  /** Size of the info header; the colour table follows it. */
  infoHeaderSize: number;
  /** Colour table entries for 1/4/8-bit images (0 means 2^bitsPerPixel). */
  colorsUsed: number;
}

const FILE_HEADER_SIZE = 14;
const SUPPORTED_BIT_DEPTHS = new Set([1, 4, 8, 16, 24, 32]);
// BITMAPINFOHEADER and its successors (V2–V5). OS/2 core headers (12 bytes)
// are not supported.
const MIN_INFO_HEADER_SIZE = 40;
const BI_RGB = 0;
const BI_BITFIELDS = 3;

export function readBmpHeader(buffer: Buffer): BmpHeader {
  if (buffer.length < FILE_HEADER_SIZE + MIN_INFO_HEADER_SIZE) {
    throw new BmpFormatError("File is too small to be a BMP image.");
  }
  if (buffer.toString("ascii", 0, 2) !== "BM") {
    throw new BmpFormatError("Missing BMP signature.");
  }

  const pixelDataOffset = buffer.readUInt32LE(10);
  const infoHeaderSize = buffer.readUInt32LE(14);
  if (infoHeaderSize < MIN_INFO_HEADER_SIZE) {
    throw new BmpFormatError("Unsupported BMP header version.");
  }

  const width = buffer.readInt32LE(18);
  const rawHeight = buffer.readInt32LE(22);
  const planes = buffer.readUInt16LE(26);
  const bitsPerPixel = buffer.readUInt16LE(28);
  const compressionCode = buffer.readUInt32LE(30);

  if (width <= 0 || rawHeight === 0) {
    throw new BmpFormatError("Invalid BMP dimensions.");
  }
  if (planes !== 1) {
    throw new BmpFormatError("Invalid BMP colour plane count.");
  }
  if (!SUPPORTED_BIT_DEPTHS.has(bitsPerPixel)) {
    throw new BmpFormatError(`Unsupported BMP bit depth: ${bitsPerPixel}.`);
  }

  let compression: BmpHeader["compression"];
  if (compressionCode === BI_RGB) {
    compression = "none";
  } else if (
    compressionCode === BI_BITFIELDS &&
    (bitsPerPixel === 16 || bitsPerPixel === 32)
  ) {
    compression = "bitfields";
  } else {
    // RLE, embedded JPEG/PNG and other variants are rare and not supported.
    throw new BmpFormatError("Unsupported BMP compression.");
  }

  const height = Math.abs(rawHeight);
  const rowStride = Math.ceil((width * bitsPerPixel) / 32) * 4;
  const pixelDataEnd = pixelDataOffset + rowStride * height;

  if (pixelDataOffset < FILE_HEADER_SIZE + infoHeaderSize) {
    throw new BmpFormatError("BMP pixel data overlaps the header.");
  }
  if (pixelDataEnd > buffer.length) {
    throw new BmpFormatError("BMP pixel data is truncated.");
  }

  return {
    width,
    height,
    bitsPerPixel: bitsPerPixel as BmpHeader["bitsPerPixel"],
    topDown: rawHeight < 0,
    compression,
    pixelDataOffset,
    rowStride,
    infoHeaderSize,
    colorsUsed: buffer.readUInt32LE(46),
  };
}
