/**
 * Onboarding store — guided tours and the keyboard shortcuts dialog.
 *
 * Owns:
 *   - Which tours the user has already seen, and how each ended.
 *   - The tour currently running, if any.
 *   - Whether the keyboard shortcuts dialog is open.
 *
 * Must NOT own:
 *   - Tour step progress (index, lifecycle). react-joyride manages that while
 *     a tour runs; only the outcome is recorded here.
 *   - Tour content, which is static configuration in `tours.ts`.
 *
 * Used by:
 *   - `AutoStartTour` (starts a tour the first time its page or controls
 *     appear), `TourRunner` (runs and ends tours), `HelpMenu` (replays tours,
 *     opens shortcuts), `ShortcutsDialog`, `OnboardingHost` (the ? key) and
 *     `PreferencesForm` (Reset tours).
 *
 * `seen` is persisted to localStorage, so tours follow the browser rather
 * than the account; moving it to the user record is planned. Rehydrated
 * after mount by `WorkspaceSidebar` (see workspace.store.ts for why).
 *
 * Client-only: never import this from a Server Component or `src/server/`.
 */

import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";
import { TOUR_IDS, type TourId, type TourOutcome } from "@/features/onboarding/onboarding.types";

interface OnboardingState {
  /**
   * Outcome of each tour the user has seen. A missing entry means the tour
   * has never run, so it may start automatically. Persisted.
   */
  seen: Partial<Record<TourId, TourOutcome>>;

  /** Tour currently on screen, or null. At most one runs at a time. */
  activeTour: TourId | null;

  /**
   * Tours that could not run during this visit because none of their steps
   * fit the screen. Auto-start skips them until the page is reloaded; they
   * are not marked seen. Not persisted.
   */
  unavailable: TourId[];

  /** True while the keyboard shortcuts dialog is open. */
  shortcutsOpen: boolean;

  /**
   * True once the persisted `seen` map has loaded. Auto-start waits for it,
   * otherwise every tour would look unseen for the first render.
   */
  hydrated: boolean;
}

interface OnboardingActions {
  /**
   * Starts a tour unless one is already running. Used for replays, so it
   * runs even if the tour was seen before.
   */
  startTour: (id: TourId) => void;

  /**
   * Starts a tour only if the state has loaded, the tour was never seen, is
   * not `unavailable`, and no other tour is running. Safe to call repeatedly.
   */
  autoStartTour: (id: TourId) => void;

  /** Records how the running tour ended and clears `activeTour`. No-op if none runs. */
  endTour: (outcome: TourOutcome) => void;

  /**
   * Clears `activeTour` without recording an outcome and adds it to
   * `unavailable`. Used when none of its steps can be shown on this screen
   * (e.g. the editor tour on a phone), so it can still run on a larger one.
   */
  abortTour: () => void;

  /** Forgets every seen tour so they start automatically again. */
  resetTours: () => void;

  setShortcutsOpen: (open: boolean) => void;

  /** Called by the persist middleware once stored state has loaded. */
  markHydrated: () => void;

  /** Restores the initial state (used by tests). Does not clear storage. */
  reset: () => void;
}

export type OnboardingStore = OnboardingState & OnboardingActions;

const initialState: OnboardingState = {
  seen: {},
  activeTour: null,
  unavailable: [],
  shortcutsOpen: false,
  hydrated: false,
};

/** Keeps only known tour IDs and outcomes from storage, which may be stale. */
function sanitizeSeen(value: unknown): Partial<Record<TourId, TourOutcome>> {
  const seen: Partial<Record<TourId, TourOutcome>> = {};
  if (!value || typeof value !== "object") return seen;
  for (const id of TOUR_IDS) {
    const outcome = (value as Record<string, unknown>)[id];
    if (outcome === "completed" || outcome === "skipped") seen[id] = outcome;
  }
  return seen;
}

export const useOnboardingStore = create<OnboardingStore>()(
  // devtools: exposes the store in Redux DevTools during development only.
  devtools(
    // persist: which tours were seen is a small per-user preference.
    persist(
      (set) => ({
        ...initialState,

        startTour: (id) =>
          set(
            (state) => (state.activeTour ? state : { activeTour: id, shortcutsOpen: false }),
            undefined,
            "onboarding/startTour",
          ),

        autoStartTour: (id) =>
          set(
            (state) =>
              state.hydrated && !state.seen[id] && !state.activeTour && !state.unavailable.includes(id)
                ? { activeTour: id }
                : state,
            undefined,
            "onboarding/autoStartTour",
          ),

        endTour: (outcome) =>
          set(
            (state) =>
              state.activeTour
                ? { activeTour: null, seen: { ...state.seen, [state.activeTour]: outcome } }
                : state,
            undefined,
            "onboarding/endTour",
          ),

        abortTour: () =>
          set(
            (state) =>
              state.activeTour
                ? { activeTour: null, unavailable: [...state.unavailable, state.activeTour] }
                : state,
            undefined,
            "onboarding/abortTour",
          ),

        resetTours: () => set({ seen: {} }, undefined, "onboarding/resetTours"),

        setShortcutsOpen: (open) => set({ shortcutsOpen: open }, undefined, "onboarding/setShortcutsOpen"),

        markHydrated: () => set({ hydrated: true }, undefined, "onboarding/markHydrated"),

        reset: () => set(initialState, undefined, "onboarding/reset"),
      }),
      {
        name: "vf-onboarding",
        version: 1,
        storage: createJSONStorage(() => localStorage),
        // Persist only the seen map; running tours, availability and dialogs
        // are per visit.
        partialize: (state) => ({ seen: state.seen }),
        merge: (persisted, current) => ({
          ...current,
          seen: sanitizeSeen((persisted as { seen?: unknown } | undefined)?.seen),
        }),
        onRehydrateStorage: () => (state) => state?.markHydrated(),
        skipHydration: true,
      },
    ),
    { name: "OnboardingStore", enabled: process.env.NODE_ENV === "development" },
  ),
);

/* ----------------------------------------------------------------------------
 * Selectors. Components must subscribe through these, not the whole store.
 * ------------------------------------------------------------------------- */

export const selectActiveTour = (state: OnboardingStore) => state.activeTour;
export const selectShortcutsOpen = (state: OnboardingStore) => state.shortcutsOpen;
export const selectHydrated = (state: OnboardingStore) => state.hydrated;
export const selectSeen = (state: OnboardingStore) => state.seen;
