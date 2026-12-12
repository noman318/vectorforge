import "server-only";
import { getServerEnv } from "@/server/config/env";
import { LocalDiskStorage } from "@/server/storage/local-disk-storage";
import type { StorageProvider } from "@/server/storage/storage-provider";

let storage: StorageProvider | undefined;

export function getStorage(): StorageProvider {
  storage ??= new LocalDiskStorage(getServerEnv().STORAGE_ROOT);
  return storage;
}

export { createStorageKey } from "@/server/storage/local-disk-storage";
export type { StorageArea, StorageProvider, StoredFile } from "@/server/storage/storage-provider";
