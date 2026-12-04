import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  InvalidStorageKeyError,
  LocalDiskStorage,
  createStorageKey,
} from "@/server/storage/local-disk-storage";

describe("LocalDiskStorage", () => {
  let root: string;
  let storage: LocalDiskStorage;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "vf-storage-"));
    storage = new LocalDiskStorage(root);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("stores, reads and deletes a file", async () => {
    const key = createStorageKey("uploads", "png");
    await storage.put(key, Buffer.from("data"));

    expect(await storage.exists(key)).toBe(true);
    expect((await storage.get(key)).toString()).toBe("data");

    await storage.delete(key);
    expect(await storage.exists(key)).toBe(false);
  });

  it("treats deleting a missing file as success", async () => {
    await expect(storage.delete(createStorageKey("temp", "svg"))).resolves.toBeUndefined();
  });

  it("never overwrites an existing file", async () => {
    const key = createStorageKey("uploads", "png");
    await storage.put(key, Buffer.from("first"));
    await expect(storage.put(key, Buffer.from("second"))).rejects.toThrow();
    expect((await storage.get(key)).toString()).toBe("first");
  });

  it.each([
    "../escape.png",
    "uploads/../../escape.png",
    "uploads/not-a-uuid.png",
    "/etc/passwd",
    "C:\\Windows\\win.ini",
    "secrets/00000000-0000-0000-0000-000000000000.png",
    "uploads/nested/00000000-0000-0000-0000-000000000000.png",
  ])("rejects unsafe key %s", async (key) => {
    await expect(storage.get(key)).rejects.toThrow(InvalidStorageKeyError);
    await expect(storage.put(key, Buffer.from("x"))).rejects.toThrow(InvalidStorageKeyError);
  });

  it("generates keys in the expected shape", () => {
    expect(createStorageKey("uploads", "JPG")).toMatch(/^uploads\/[0-9a-f-]{36}\.jpg$/);
  });
});
