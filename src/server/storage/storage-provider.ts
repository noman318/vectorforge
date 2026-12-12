import "server-only";

/** Top-level storage areas. Keys always start with one of these. */
export type StorageArea = "uploads" | "outputs" | "temp";

/**
 * Private file storage. Implementations must never expose files publicly;
 * files are served only through authenticated route handlers.
 */
export interface StorageProvider {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  /** Deletes a file. Succeeds if the file is already gone. */
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** Lists stored files in an area, with their last-modified time. */
  list(area: StorageArea): Promise<StoredFile[]>;
}

export interface StoredFile {
  key: string;
  modifiedAt: Date;
}
