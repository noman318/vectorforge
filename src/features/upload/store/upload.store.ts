/**
 * Upload store — the list of files the user is uploading on `/convert`.
 *
 * Owns:
 *   - One entry per file the user added (name, size, lifecycle status).
 *   - For uploaded files, the latest `ConversionDto` snapshot from the API,
 *     refreshed by `useConversionPolling` while a job is active.
 *   - The display order of those entries.
 *
 * Must NOT own:
 *   - `File` objects, `blob:` preview URLs or XHR handles. Those are
 *     browser-only objects and live in `upload.files.ts`, keyed by the same ID.
 *   - The authoritative conversion record. Once uploaded, the server owns it;
 *     the store keeps only the `ConversionDto` snapshot returned by the API
 *     so the row can display it.
 *
 * Used by:
 *   - Writers: `useUploadActions` (uploads, removals), `useConversionActions`
 *     (start, cancel, retry) and `useConversionPolling` (status refresh).
 *   - Readers: `UploadPanel`, `UploadDropzone`, `UploadItemRow`,
 *     `ConversionSettings`.
 *
 * Not persisted: entries reference in-memory files that do not survive a
 * page reload, so restoring them would show rows that cannot be acted on.
 *
 * Client-only: never import this from a Server Component or `src/server/`.
 */

import { create } from "zustand";
import { devtools } from "zustand/middleware";
import { isDocumentFormat, type ConversionDto } from "@/types/conversion";
import type { UploadError, UploadItem } from "@/features/upload/upload.types";

interface UploadState {
  /**
   * Upload item IDs in the order the user added them. Drives list rendering.
   * Invariant: contains exactly the keys of `items`, with no duplicates.
   */
  order: string[];

  /** Upload entries keyed by their client-generated ID. */
  items: Record<string, UploadItem>;
}

interface UploadActions {
  /** Appends new entries to the end of the list, in the given order. */
  addItems: (items: UploadItem[]) => void;

  /**
   * Updates the byte progress of an upload. `progress` is a fraction in
   * 0..1 and is clamped to that range. Ignored unless the item is still
   * `uploading`, so late progress events after a cancel or a server
   * response cannot move an item backwards.
   */
  setProgress: (id: string, progress: number) => void;

  /**
   * Marks that every byte has been sent and the server is validating the
   * file. Ignored unless the item is `uploading`.
   */
  markVerifying: (id: string) => void;

  /** Records the server's conversion for a successful upload. */
  markUploaded: (id: string, conversion: ConversionDto) => void;

  /** Records a failed upload with the error to show to the user. */
  markFailed: (id: string, error: UploadError) => void;

  /**
   * Marks an uploaded item as being deleted on the server. Ignored unless
   * the item is `uploaded`.
   */
  markRemoving: (id: string) => void;

  /**
   * Returns a `removing` item to `uploaded` after the server refused or
   * failed the deletion, keeping `message` so the row can explain why.
   */
  restoreAfterFailedRemoval: (id: string, message: string) => void;

  /**
   * Replaces the conversion snapshot of an uploaded item with a newer one
   * from the API and clears any previous action error. Ignored unless the
   * item is `uploaded`, so a poll response cannot resurrect a removed row.
   */
  updateConversion: (id: string, conversion: ConversionDto) => void;

  /**
   * Shows `message` on an uploaded item after a convert, cancel or retry
   * request failed. The conversion snapshot is left unchanged.
   */
  setActionError: (id: string, message: string) => void;

  /** Removes an entry from the list. The caller releases its local file. */
  removeItem: (id: string) => void;

  /** Clears every entry. Used by tests; the caller releases local files. */
  reset: () => void;
}

export type UploadStore = UploadState & UploadActions;

const initialState: UploadState = {
  order: [],
  items: {},
};

/**
 * Replaces one item if it exists and `canUpdate` accepts its current state.
 * Returns the unchanged state otherwise, so Zustand skips the re-render.
 */
function updateItem(
  state: UploadStore,
  id: string,
  canUpdate: (item: UploadItem) => boolean,
  update: (item: UploadItem) => UploadItem,
): UploadStore | Partial<UploadStore> {
  const item = state.items[id];
  if (!item || !canUpdate(item)) return state;
  return { items: { ...state.items, [id]: update(item) } };
}

export const useUploadStore = create<UploadStore>()(
  // devtools: exposes the store in Redux DevTools during development only.
  devtools(
    (set) => ({
      ...initialState,

      addItems: (newItems) =>
        set(
          (state) => {
            const items = { ...state.items };
            const order = [...state.order];
            for (const item of newItems) {
              if (items[item.id]) continue; // keep the `order` invariant
              items[item.id] = item;
              order.push(item.id);
            }
            return { items, order };
          },
          undefined,
          "upload/addItems",
        ),

      setProgress: (id, progress) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) => item.status.kind === "uploading",
              (item) => ({
                ...item,
                status: {
                  kind: "uploading",
                  progress: Math.min(1, Math.max(0, progress)),
                },
              }),
            ),
          undefined,
          "upload/setProgress",
        ),

      markVerifying: (id) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) => item.status.kind === "uploading",
              (item) => ({ ...item, status: { kind: "verifying" } }),
            ),
          undefined,
          "upload/markVerifying",
        ),

      markUploaded: (id, conversion) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) =>
                item.status.kind === "uploading" || item.status.kind === "verifying",
              (item) => ({ ...item, status: { kind: "uploaded", conversion } }),
            ),
          undefined,
          "upload/markUploaded",
        ),

      markFailed: (id, error) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) =>
                item.status.kind === "uploading" || item.status.kind === "verifying",
              (item) => ({ ...item, status: { kind: "failed", error } }),
            ),
          undefined,
          "upload/markFailed",
        ),

      markRemoving: (id) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) => item.status.kind === "uploaded",
              (item) =>
                item.status.kind === "uploaded"
                  ? {
                      ...item,
                      status: { kind: "removing", conversion: item.status.conversion },
                    }
                  : item,
            ),
          undefined,
          "upload/markRemoving",
        ),

      restoreAfterFailedRemoval: (id, message) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) => item.status.kind === "removing",
              (item) =>
                item.status.kind === "removing"
                  ? {
                      ...item,
                      status: {
                        kind: "uploaded",
                        conversion: item.status.conversion,
                        actionError: message,
                      },
                    }
                  : item,
            ),
          undefined,
          "upload/restoreAfterFailedRemoval",
        ),

      updateConversion: (id, conversion) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) => item.status.kind === "uploaded",
              (item) => ({ ...item, status: { kind: "uploaded", conversion } }),
            ),
          undefined,
          "upload/updateConversion",
        ),

      setActionError: (id, message) =>
        set(
          (state) =>
            updateItem(
              state,
              id,
              (item) => item.status.kind === "uploaded",
              (item) =>
                item.status.kind === "uploaded"
                  ? { ...item, status: { ...item.status, actionError: message } }
                  : item,
            ),
          undefined,
          "upload/setActionError",
        ),

      removeItem: (id) =>
        set(
          (state) => {
            if (!state.items[id]) return state;
            const items = { ...state.items };
            delete items[id];
            return { items, order: state.order.filter((itemId) => itemId !== id) };
          },
          undefined,
          "upload/removeItem",
        ),

      reset: () => set(initialState, undefined, "upload/reset"),
    }),
    { name: "UploadStore", enabled: process.env.NODE_ENV === "development" },
  ),
);

/* ----------------------------------------------------------------------------
 * Selectors. Components must subscribe through these, not the whole store.
 * ------------------------------------------------------------------------- */

export const selectOrder = (state: UploadStore) => state.order;

export const selectItem = (id: string) => (state: UploadStore) => state.items[id];

/**
 * Number of entries that count towards the batch limit. Rejected and failed
 * entries are excluded: they hold no server resources, and the user should
 * not have to clear errors before adding replacement files.
 */
export function countActiveItems(state: UploadState): number {
  let count = 0;
  for (const id of state.order) {
    const kind = state.items[id]?.status.kind;
    if (kind !== "rejected" && kind !== "failed") count++;
  }
  return count;
}

export const selectActiveCount = (state: UploadStore) => countActiveItems(state);

/** Number of entries successfully stored on the server. */
export const selectUploadedCount = (state: UploadStore) =>
  state.order.filter((id) => {
    const kind = state.items[id]?.status.kind;
    return kind === "uploaded" || kind === "removing";
  }).length;

/** True once any entry has a completed conversion (starts the results tour). */
export const selectHasCompleted = (state: UploadStore) =>
  state.order.some((id) => {
    const status = state.items[id]?.status;
    return status?.kind === "uploaded" && status.conversion.status === "COMPLETED";
  });

/**
 * IDs of uploaded raster items whose conversion can be started with the
 * current settings (status UPLOADED). Documents are imported automatically
 * and never need conversion settings. Returns a new array on every call, so
 * components must wrap it in `useShallow` to avoid re-rendering on every
 * store change.
 */
export const selectStartableIds = (state: UploadStore) =>
  state.order.filter((id) => {
    const status = state.items[id]?.status;
    return (
      status?.kind === "uploaded" &&
      status.conversion.status === "UPLOADED" &&
      !isDocumentFormat(status.conversion.originalFile.format)
    );
  });
