import { describe, expect, it } from "vitest";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { formatBytes } from "@/lib/format";
import { precheckFile } from "@/features/upload/upload.validation";
import { sanitizeFilename } from "@/server/uploads/upload.service";

describe("precheckFile", () => {
  it.each(["a.png", "b.JPG", "c.jpeg", "d.webp", "e.bmp"])("accepts %s", (name) => {
    expect(precheckFile({ name, size: 100 })).toBeNull();
  });

  it("rejects unsupported extensions", () => {
    expect(precheckFile({ name: "a.gif", size: 100 })?.code).toBe("UNSUPPORTED_FORMAT");
    expect(precheckFile({ name: "noextension", size: 100 })?.code).toBe("UNSUPPORTED_FORMAT");
  });

  it("rejects empty and oversized files", () => {
    expect(precheckFile({ name: "a.png", size: 0 })?.code).toBe("FILE_EMPTY");
    expect(precheckFile({ name: "a.png", size: UPLOAD_LIMITS.maxFileSizeBytes + 1 })?.code).toBe(
      "FILE_TOO_LARGE",
    );
  });
});

describe("formatBytes", () => {
  it("formats with binary units", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(25 * 1024 * 1024)).toBe("25 MB");
  });
});

describe("sanitizeFilename", () => {
  it("strips directories and control characters", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("C:\\Users\\me\\logo.png")).toBe("logo.png");
    expect(sanitizeFilename("lo\u0000go\n.png")).toBe("logo.png");
  });

  it("falls back for empty names and truncates long ones", () => {
    expect(sanitizeFilename("   ")).toBe("untitled");
    expect(sanitizeFilename(`${"a".repeat(300)}.png`)).toHaveLength(255);
  });
});
