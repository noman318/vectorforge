"use client";

import { useEffect, useMemo } from "react";
import { EVENTS, Joyride, STATUS, type EventData, type Step } from "react-joyride";
import { TourTooltip } from "@/features/onboarding/components/tour-tooltip";
import { useOnboardingStore } from "@/features/onboarding/store/onboarding.store";
import { TOURS } from "@/features/onboarding/tours";
import type { TourId } from "@/features/onboarding/onboarding.types";

/** Below Tailwind's `sm` breakpoint only steps marked `mobile` are shown. */
const PHONE_QUERY = "(max-width: 639px)";

function findTarget(target: string): HTMLElement | null {
  const element = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  // Hidden controls (e.g. panels collapsed on small screens) have no boxes.
  return element && element.getClientRects().length > 0 ? element : null;
}

/**
 * Steps of a tour that can be shown right now: targets that are on screen,
 * and only phone-friendly steps on phones. Centred steps use the body.
 */
function buildSteps(id: TourId): Step[] {
  const isPhone = window.matchMedia(PHONE_QUERY).matches;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const steps: Step[] = [];
  for (const definition of TOURS[id].steps) {
    if (isPhone && !definition.mobile) continue;
    const target = definition.target ? findTarget(definition.target) : document.body;
    if (!target) continue;
    steps.push({
      target,
      title: definition.title,
      content: definition.content,
      // Floating UI flips and shifts the card when the preferred side has no room.
      placement: definition.target ? (definition.placement ?? "bottom") : "center",
      scrollDuration: reduceMotion ? 0 : 300,
    });
  }
  return steps;
}

/**
 * Runs the active tour with react-joyride. Loaded on demand by
 * `OnboardingHost`, so Joyride is only downloaded when a tour starts.
 */
export function TourRunner({ id }: { id: TourId }) {
  const endTour = useOnboardingStore((s) => s.endTour);
  const abortTour = useOnboardingStore((s) => s.abortTour);
  // Targets are resolved once, when the tour starts.
  const steps = useMemo(() => buildSteps(id), [id]);
  const isEmpty = steps.length === 0;

  // Nothing to point at on this screen; leave the tour unseen for later.
  useEffect(() => {
    if (isEmpty) abortTour();
  }, [isEmpty, abortTour]);

  if (isEmpty) return null;

  function onEvent(data: EventData) {
    if (data.type !== EVENTS.TOUR_END) return;
    endTour(data.status === STATUS.FINISHED ? "completed" : "skipped");
  }

  return (
    <Joyride
      key={id}
      run
      continuous
      steps={steps}
      onEvent={onEvent}
      tooltipComponent={TourTooltip}
      options={{
        buttons: ["back", "primary", "skip"],
        skipBeacon: true,
        // Clicking outside a step should not end or advance the tour by accident.
        overlayClickAction: false,
        // Esc is handled by TourTooltip so it skips rather than advances.
        dismissKeyAction: false,
        blockTargetInteraction: true,
        overlayColor: "rgb(23 26 29 / 45%)",
        primaryColor: "var(--color-vf-accent)",
        backgroundColor: "var(--color-vf-surface)",
        textColor: "var(--color-vf-text)",
        spotlightPadding: 6,
        spotlightRadius: 10,
        zIndex: 60,
      }}
    />
  );
}
