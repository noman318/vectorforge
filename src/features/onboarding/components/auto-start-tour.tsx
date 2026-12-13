"use client";

import { useEffect } from "react";
import {
  selectActiveTour,
  selectHydrated,
  selectSeen,
  useOnboardingStore,
} from "@/features/onboarding/store/onboarding.store";
import type { TourId } from "@/features/onboarding/onboarding.types";

/** Lets the page settle (and its controls appear) before a tour points at them. */
const START_DELAY_MS = 600;

/**
 * Starts tour `id` the first time this component is mounted for a user who
 * has not seen it. Render it where the tour's controls are, e.g. only once a
 * conversion has finished, so the tour appears when it becomes relevant. If
 * another tour is running it waits and tries again when that one ends.
 */
export function AutoStartTour({ id }: { id: TourId }) {
  const hydrated = useOnboardingStore(selectHydrated);
  const activeTour = useOnboardingStore(selectActiveTour);
  // Seen, or unable to run on this screen: either way, do not start it.
  const isDone = useOnboardingStore((s) => Boolean(selectSeen(s)[id]) || s.unavailable.includes(id));

  useEffect(() => {
    if (!hydrated || activeTour || isDone) return;
    const timer = window.setTimeout(() => useOnboardingStore.getState().autoStartTour(id), START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [hydrated, activeTour, isDone, id]);

  return null;
}
