import "server-only";

/**
 * Makes the background transparent by flood-filling from the image border.
 *
 * The background colour is the most common colour among border pixels.
 * Every border pixel close to it seeds a 4-connected fill, so enclosed
 * regions of the same colour (e.g. the inside of a letter "O") are kept.
 *
 * Operates in place on an RGBA buffer and returns the number of pixels made
 * transparent.
 */
export function removeBackground(
  data: Buffer,
  width: number,
  height: number,
  tolerance = 28,
): number {
  const pixelCount = width * height;
  if (pixelCount === 0) return 0;

  const background = dominantBorderColor(data, width, height);
  if (!background) return 0; // border is already transparent

  const maxDistanceSq = tolerance * tolerance * 3;
  const matches = (i: number) => {
    const o = i * 4;
    if (data[o + 3] === 0) return true;
    const dr = data[o] - background[0];
    const dg = data[o + 1] - background[1];
    const db = data[o + 2] - background[2];
    return dr * dr + dg * dg + db * db <= maxDistanceSq;
  };

  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let head = 0;
  let tail = 0;

  const seed = (i: number) => {
    if (!visited[i] && matches(i)) {
      visited[i] = 1;
      queue[tail++] = i;
    }
  };

  for (let x = 0; x < width; x++) {
    seed(x);
    seed((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    seed(y * width);
    seed(y * width + width - 1);
  }

  let removed = 0;
  while (head < tail) {
    const i = queue[head++];
    if (data[i * 4 + 3] !== 0) {
      data[i * 4 + 3] = 0;
      removed++;
    }
    const x = i % width;
    if (x > 0) seed(i - 1);
    if (x < width - 1) seed(i + 1);
    if (i >= width) seed(i - width);
    if (i < pixelCount - width) seed(i + width);
  }

  return removed;
}

/** Most frequent opaque border colour, quantised to 5 bits per channel. */
function dominantBorderColor(
  data: Buffer,
  width: number,
  height: number,
): [number, number, number] | null {
  const counts = new Map<number, { count: number; r: number; g: number; b: number }>();

  const add = (i: number) => {
    const o = i * 4;
    if (data[o + 3] < 128) return;
    const key = ((data[o] >> 3) << 10) | ((data[o + 1] >> 3) << 5) | (data[o + 2] >> 3);
    const entry = counts.get(key);
    if (entry) {
      entry.count++;
      entry.r += data[o];
      entry.g += data[o + 1];
      entry.b += data[o + 2];
    } else {
      counts.set(key, { count: 1, r: data[o], g: data[o + 1], b: data[o + 2] });
    }
  };

  for (let x = 0; x < width; x++) {
    add(x);
    add((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    add(y * width);
    add(y * width + width - 1);
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  if (!best) return null;
  return [
    Math.round(best.r / best.count),
    Math.round(best.g / best.count),
    Math.round(best.b / best.count),
  ];
}
