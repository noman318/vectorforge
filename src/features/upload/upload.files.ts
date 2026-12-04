/**
 * Registry of browser-only objects for uploads, keyed by upload item ID.
 *
 * `File` objects, object URLs and in-flight request handles must not live in
 * the Zustand store (Claude.md §11), so they are kept here and looked up by
 * the same ID the store uses.
 */

interface LocalFileEntry {
  file: File;
  /** `blob:` URL for the thumbnail. Revoked in `release()`. */
  previewUrl: string;
  /** Cancels the in-flight upload request, if any. */
  abort?: () => void;
}

const entries = new Map<string, LocalFileEntry>();

export const localFiles = {
  register(id: string, file: File): void {
    entries.set(id, { file, previewUrl: URL.createObjectURL(file) });
  },

  getPreviewUrl(id: string): string | undefined {
    return entries.get(id)?.previewUrl;
  },

  setAbort(id: string, abort: (() => void) | undefined): void {
    const entry = entries.get(id);
    if (entry) entry.abort = abort;
  },

  /** Cancels any in-flight request and frees the preview URL. */
  release(id: string): void {
    const entry = entries.get(id);
    if (!entry) return;
    entry.abort?.();
    URL.revokeObjectURL(entry.previewUrl);
    entries.delete(id);
  },
};
