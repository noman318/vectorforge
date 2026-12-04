import { describe, expect, it } from "vitest";
import { parseConversionOptions } from "@/lib/validation/conversion-options";
import { isTerminalStatus } from "@/types/conversion";

const validOptions = {
  mode: "color",
  detailLevel: 60,
  colorCount: 16,
  smoothing: 50,
  removeBackground: false,
};

describe("parseConversionOptions", () => {
  it("accepts valid options", () => {
    const result = parseConversionOptions(validOptions);
    expect(result.success).toBe(true);
  });

  it("accepts optional engine-specific fields", () => {
    const result = parseConversionOptions({ ...validOptions, threshold: 128 });
    expect(result.success).toBe(true);
  });

  it("rejects an unknown mode", () => {
    const result = parseConversionOptions({ ...validOptions, mode: "magic" });
    expect(result.success).toBe(false);
  });

  it("rejects out-of-range values", () => {
    expect(parseConversionOptions({ ...validOptions, colorCount: 1 }).success).toBe(false);
    expect(parseConversionOptions({ ...validOptions, threshold: 256 }).success).toBe(false);
  });

  it("rejects non-integer values", () => {
    const result = parseConversionOptions({ ...validOptions, detailLevel: 10.5 });
    expect(result.success).toBe(false);
  });

  it("rejects non-object input", () => {
    expect(parseConversionOptions(null).success).toBe(false);
    expect(parseConversionOptions("color").success).toBe(false);
  });
});

describe("isTerminalStatus", () => {
  it("identifies terminal statuses", () => {
    expect(isTerminalStatus("COMPLETED")).toBe(true);
    expect(isTerminalStatus("FAILED")).toBe(true);
    expect(isTerminalStatus("CANCELLED")).toBe(true);
    expect(isTerminalStatus("PROCESSING")).toBe(false);
  });
});
