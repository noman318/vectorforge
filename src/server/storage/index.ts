import "server-only";
import { getServerEnv } from "@/server/config/env";
import { LocalDiskStorage } from "@/server/storage/local-disk-storage";
import { S3Storage } from "@/server/storage/s3-storage";
import type { StorageProvider } from "@/server/storage/storage-provider";

let storage: StorageProvider | undefined;

function createStorage(): StorageProvider {
  const env = getServerEnv();
  if (env.STORAGE_DRIVER === "local") return new LocalDiskStorage(env.STORAGE_ROOT);

  if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    throw new Error("STORAGE_DRIVER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.");
  }
  return new S3Storage({
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
  });
}

/** The configured private storage (STORAGE_DRIVER). */
export function getStorage(): StorageProvider {
  storage ??= createStorage();
  return storage;
}

export { createStorageKey } from "@/server/storage/local-disk-storage";
export type { StorageArea, StorageProvider, StoredFile } from "@/server/storage/storage-provider";
