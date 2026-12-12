/**
 * Preferences store — per-user defaults edited on `/settings`.
 *
 * Owns:
 *   - Defaults for new conversions (mode, whether advanced settings start open).
 *   - Editor preferences (initial zoom, transparency checkerboard).
 *   - Export defaults (format, PNG scale).
 *
 * Must NOT own:
 *   - Documents, files or conversion data (§11 forbids persisting them).
 *   - The options of a conversion in progress: `ConversionSettings` starts
 *     from these defaults but keeps its own edits locally.
 *
 * Used by:
 *   - `PreferencesForm` (reads and writes everything).
 *   - `ConversionSettings`, `EditorWorkspace`, `EditorCanvas`,
 *     `EditorToolbar` (read).
 *
 * Persisted to localStorage because there are no user accounts yet; once
 * authentication exists (Phase 8) these move to the user record.
 *
 * Client-only: never import this from a Server Component or `src/server/`.
 */

import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";
import { CONVERSION_MODES, type ConversionMode } from "@/types/conversion";
import { EXPORT_FORMATS, type ExportFormat } from "@/types/export";

export const PNG_SCALES = [1, 2, 4] as const;
export type PngScale = (typeof PNG_SCALES)[number];

interface PreferencesState {
  /** Mode preselected on `/convert`. One of CONVERSION_MODES. */
  defaultMode: ConversionMode;
  /** Whether the advanced settings panel starts expanded on `/convert`. */
  showAdvancedByDefault: boolean;
  /** Zoom applied when a document opens: fit the viewport, or 100%. */
  editorInitialZoom: "fit" | "actual";
  /** Draws a checkerboard behind the document so transparency is visible. */
  showCheckerboard: boolean;
  /** Format used by the editor's main Export button and Ctrl/⌘+E. */
  defaultExportFormat: ExportFormat;
  /** PNG export size as a multiple of the document width (1, 2 or 4). */
  pngScale: PngScale;
}

interface PreferencesActions {
  /** Merges the given preferences. Values are validated by their types. */
  update: (changes: Partial<PreferencesState>) => void;
  /** Restores every preference to its default. Also clears the stored copy. */
  reset: () => void;
}

export type PreferencesStore = PreferencesState & PreferencesActions;

export const DEFAULT_PREFERENCES: PreferencesState = {
  defaultMode: "logo",
  showAdvancedByDefault: false,
  editorInitialZoom: "fit",
  showCheckerboard: true,
  defaultExportFormat: "svg",
  pngScale: 1,
};

/** Drops stored values that are no longer valid (e.g. a removed mode). */
function sanitize(stored: Partial<PreferencesState>): Partial<PreferencesState> {
  const result: Partial<PreferencesState> = {};
  if (stored.defaultMode && CONVERSION_MODES.includes(stored.defaultMode)) {
    result.defaultMode = stored.defaultMode;
  }
  if (typeof stored.showAdvancedByDefault === "boolean") {
    result.showAdvancedByDefault = stored.showAdvancedByDefault;
  }
  if (stored.editorInitialZoom === "fit" || stored.editorInitialZoom === "actual") {
    result.editorInitialZoom = stored.editorInitialZoom;
  }
  if (typeof stored.showCheckerboard === "boolean") result.showCheckerboard = stored.showCheckerboard;
  if (stored.defaultExportFormat && EXPORT_FORMATS.includes(stored.defaultExportFormat)) {
    result.defaultExportFormat = stored.defaultExportFormat;
  }
  if (stored.pngScale && PNG_SCALES.includes(stored.pngScale)) result.pngScale = stored.pngScale;
  return result;
}

export const usePreferencesStore = create<PreferencesStore>()(
  // devtools: exposes the store in Redux DevTools during development only.
  devtools(
    // persist: small per-user preferences are the only state §11 allows to persist.
    persist(
      (set) => ({
        ...DEFAULT_PREFERENCES,

        update: (changes) =>
          set(sanitize(changes as Partial<PreferencesState>), undefined, "preferences/update"),

        reset: () => set(DEFAULT_PREFERENCES, undefined, "preferences/reset"),
      }),
      {
        name: "vf-preferences",
        version: 1,
        storage: createJSONStorage(() => localStorage),
        // Persist only data fields, never actions.
        partialize: (state): PreferencesState => ({
          defaultMode: state.defaultMode,
          showAdvancedByDefault: state.showAdvancedByDefault,
          editorInitialZoom: state.editorInitialZoom,
          showCheckerboard: state.showCheckerboard,
          defaultExportFormat: state.defaultExportFormat,
          pngScale: state.pngScale,
        }),
        // Validate whatever is in storage; it may be stale or hand-edited.
        merge: (persisted, current) => ({
          ...current,
          ...sanitize((persisted ?? {}) as Partial<PreferencesState>),
        }),
        // Rehydrated after mount by `WorkspaceSidebar` so the first client
        // render matches the server HTML (see workspace.store.ts).
        skipHydration: true,
      },
    ),
    { name: "PreferencesStore", enabled: process.env.NODE_ENV === "development" },
  ),
);

/* ----------------------------------------------------------------------------
 * Selectors. Components must subscribe through these, not the whole store.
 * ------------------------------------------------------------------------- */

export const selectDefaultMode = (state: PreferencesStore) => state.defaultMode;
export const selectShowAdvancedByDefault = (state: PreferencesStore) => state.showAdvancedByDefault;
export const selectEditorInitialZoom = (state: PreferencesStore) => state.editorInitialZoom;
export const selectShowCheckerboard = (state: PreferencesStore) => state.showCheckerboard;
export const selectDefaultExportFormat = (state: PreferencesStore) => state.defaultExportFormat;
export const selectPngScale = (state: PreferencesStore) => state.pngScale;
