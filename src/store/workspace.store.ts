/**
 * Workspace store — layout preferences for the workspace shell.
 *
 * Owns:
 *   - Small, per-user UI preferences for the workspace chrome (sidebar state).
 *
 * Must NOT own:
 *   - Server data (conversion jobs, history, uploads) — that is server-owned.
 *   - Editor document state — that belongs in the editor's own store.
 *   - Transient UI (open menus, hover) — keep that in component state.
 *
 * Used by:
 *   - `WorkspaceSidebar` (reads `isSidebarCollapsed`, calls `toggleSidebar`).
 *
 * Client-only: never import this from a Server Component or `src/server/`.
 */

import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";

interface WorkspaceState {
  /**
   * Whether the workspace sidebar is collapsed to icons only.
   * `false` (expanded) is the default so labels are visible on first use.
   */
  isSidebarCollapsed: boolean;
}

interface WorkspaceActions {
  /** Flips `isSidebarCollapsed`. Persisted to localStorage. */
  toggleSidebar: () => void;

  /** Restores the initial state. Used by tests; does not clear storage. */
  reset: () => void;
}

export type WorkspaceStore = WorkspaceState & WorkspaceActions;

const initialState: WorkspaceState = {
  isSidebarCollapsed: false,
};

export const useWorkspaceStore = create<WorkspaceStore>()(
  // devtools: exposes the store in Redux DevTools during development only.
  devtools(
    // persist: the sidebar preference is a small per-user setting, which is
    // the only kind of state §11 allows us to persist.
    persist(
      (set) => ({
        ...initialState,

        toggleSidebar: () =>
          set(
            (state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed }),
            undefined,
            "workspace/toggleSidebar",
          ),

        reset: () => set(initialState, undefined, "workspace/reset"),
      }),
      {
        name: "vf-workspace",
        version: 1,
        storage: createJSONStorage(() => localStorage),
        // Persist only data fields, never actions.
        partialize: (state) => ({
          isSidebarCollapsed: state.isSidebarCollapsed,
        }),
        // The server cannot read localStorage, so it always renders the
        // initial state. Rehydrating automatically on store creation would
        // make the first client render differ from the server HTML and cause
        // a hydration mismatch. Instead, `WorkspaceSidebar` calls
        // `useWorkspaceStore.persist.rehydrate()` after mount.
        skipHydration: true,
      },
    ),
    { name: "WorkspaceStore", enabled: process.env.NODE_ENV === "development" },
  ),
);

/** Selectors. Components must subscribe through these, not the whole store. */
export const selectIsSidebarCollapsed = (state: WorkspaceStore) =>
  state.isSidebarCollapsed;
export const selectToggleSidebar = (state: WorkspaceStore) =>
  state.toggleSidebar;
