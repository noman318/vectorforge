import "server-only";

/** CSS px per unit, at the CSS reference resolution of 96 DPI. */
const PX_PER_UNIT: Record<string, number> = {
  "": 1,
  px: 1,
  pt: 96 / 72,
  pc: 16,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  q: 96 / 101.6,
};

/** Converts an SVG length like `210mm` to px. Percentages and invalid values give null. */
export function lengthToPx(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(value);
  if (!match) return null;
  const factor = PX_PER_UNIT[match[2].toLowerCase()];
  const number = Number.parseFloat(match[1]);
  if (factor === undefined || !Number.isFinite(number) || number <= 0) return null;
  return number * factor;
}

export function parseViewBox(value: string | undefined): [number, number, number, number] | null {
  const parts = (value ?? "").trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || !parts.every(Number.isFinite) || parts[2] <= 0 || parts[3] <= 0) {
    return null;
  }
  return parts as [number, number, number, number];
}

/** Reads a root attribute from SVG markup (good enough for sanitised output). */
function rootAttribute(svg: string, name: string): string | undefined {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  return new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i").exec(root)?.[1];
}

/**
 * Display size of an SVG in px: width/height when absolute, otherwise the
 * viewBox size. Null when neither gives a usable size.
 */
export function readSvgSize(svg: string): { width: number; height: number } | null {
  const viewBox = parseViewBox(rootAttribute(svg, "viewBox"));
  const width = lengthToPx(rootAttribute(svg, "width")) ?? viewBox?.[2] ?? null;
  const height = lengthToPx(rootAttribute(svg, "height")) ?? viewBox?.[3] ?? null;
  return width && height ? { width, height } : null;
}
