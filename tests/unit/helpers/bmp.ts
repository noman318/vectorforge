/**
 * Builds an uncompressed BMP (BITMAPINFOHEADER) for tests. Pixel bytes are
 * zero-filled; only the structure matters for header validation.
 */
export function createBmp(options: {
  width: number;
  height: number;
  bitsPerPixel?: number;
  topDown?: boolean;
  compression?: number;
  /** Bytes to cut off the end of the file, to simulate truncation. */
  truncateBy?: number;
}): Buffer {
  const { width, height, bitsPerPixel = 24, topDown = false, compression = 0 } = options;
  const rowStride = Math.ceil((width * bitsPerPixel) / 32) * 4;
  const paletteSize = bitsPerPixel <= 8 ? 4 * 2 ** bitsPerPixel : 0;
  const pixelDataOffset = 14 + 40 + paletteSize;
  const fileSize = pixelDataOffset + rowStride * height;

  const buffer = Buffer.alloc(fileSize);
  buffer.write("BM", 0, "ascii");
  buffer.writeUInt32LE(fileSize, 2);
  buffer.writeUInt32LE(pixelDataOffset, 10);
  buffer.writeUInt32LE(40, 14);
  buffer.writeInt32LE(width, 18);
  buffer.writeInt32LE(topDown ? -height : height, 22);
  buffer.writeUInt16LE(1, 26);
  buffer.writeUInt16LE(bitsPerPixel, 28);
  buffer.writeUInt32LE(compression, 30);

  return options.truncateBy ? buffer.subarray(0, fileSize - options.truncateBy) : buffer;
}
