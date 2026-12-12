import { beforeEach, describe, expect, it } from "vitest";
import {
  countActiveItems,
  selectUploadedCount,
  useUploadStore,
} from "@/features/upload/store/upload.store";
import type { UploadItem } from "@/features/upload/upload.types";
import type { ConversionDto } from "@/types/conversion";

const conversion: ConversionDto = {
  id: "665f00000000000000000001",
  status: "UPLOADED",
  originalFile: { filename: "a.png", format: "png", size: 10, width: 4, height: 3 },
  engine: null,
  options: null,
  output: null,
  processingTimeMs: null,
  error: null,
  createdAt: "2026-12-04T00:00:00.000Z",
  updatedAt: "2026-12-04T00:00:00.000Z",
  expiresAt: null,
  warnings: [],
};

function uploading(id: string): UploadItem {
  return { id, name: `${id}.png`, size: 10, status: { kind: "uploading", progress: 0 } };
}

const store = () => useUploadStore.getState();
const statusOf = (id: string) => store().items[id]?.status;

describe("useUploadStore", () => {
  beforeEach(() => store().reset());

  it("adds items in order and ignores duplicate IDs", () => {
    store().addItems([uploading("a"), uploading("b")]);
    store().addItems([uploading("a")]);
    expect(store().order).toEqual(["a", "b"]);
  });

  it("moves an item through the upload lifecycle", () => {
    store().addItems([uploading("a")]);

    store().setProgress("a", 0.5);
    expect(statusOf("a")).toEqual({ kind: "uploading", progress: 0.5 });

    store().markVerifying("a");
    expect(statusOf("a")).toEqual({ kind: "verifying" });

    store().markUploaded("a", conversion);
    expect(statusOf("a")).toEqual({ kind: "uploaded", conversion });
  });

  it("clamps progress to 0..1", () => {
    store().addItems([uploading("a")]);
    store().setProgress("a", 1.7);
    expect(statusOf("a")).toEqual({ kind: "uploading", progress: 1 });
  });

  it("ignores progress events that arrive after verification starts", () => {
    store().addItems([uploading("a")]);
    store().markVerifying("a");
    store().setProgress("a", 0.9);
    expect(statusOf("a")).toEqual({ kind: "verifying" });
  });

  it("restores an item when removal fails", () => {
    store().addItems([uploading("a")]);
    store().markUploaded("a", conversion);
    store().markRemoving("a");
    expect(statusOf("a")).toEqual({ kind: "removing", conversion });

    store().restoreAfterFailedRemoval("a", "Server error");
    expect(statusOf("a")).toEqual({ kind: "uploaded", conversion, actionError: "Server error" });
  });

  it("removes items and keeps order consistent", () => {
    store().addItems([uploading("a"), uploading("b")]);
    store().removeItem("a");
    expect(store().order).toEqual(["b"]);
    expect(store().items.a).toBeUndefined();
  });

  it("excludes rejected and failed items from the batch count", () => {
    store().addItems([
      uploading("a"),
      uploading("b"),
      {
        id: "c",
        name: "c.gif",
        size: 1,
        status: { kind: "rejected", error: { code: "UNSUPPORTED_FORMAT", message: "" } },
      },
    ]);
    store().markFailed("b", { code: "CORRUPT_IMAGE", message: "" });
    store().markUploaded("a", conversion);

    expect(countActiveItems(store())).toBe(1);
    expect(selectUploadedCount(store())).toBe(1);
  });
});
