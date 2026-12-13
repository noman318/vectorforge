"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { ShortcutsDialog } from "@/features/onboarding/components/shortcuts-dialog";
import { selectActiveTour, useOnboardingStore } from "@/features/onboarding/store/onboarding.store";

// Joyride is only needed while a tour runs, so it is loaded on demand.
const TourRunner = dynamic(
  () => import("@/features/onboarding/components/tour-runner").then((module) => module.TourRunner),
  { ssr: false },
);

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * Mounted once by the workspace layout: runs the active tour, hosts the
 * shortcuts dialog and opens it with ?.
 */
export function OnboardingHost() {
  const activeTour = useOnboardingStore(selectActiveTour);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "?" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const { activeTour: running, shortcutsOpen, setShortcutsOpen } = useOnboardingStore.getState();
      if (running) return;
      event.preventDefault();
      setShortcutsOpen(!shortcutsOpen);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      {activeTour && <TourRunner id={activeTour} />}
      <ShortcutsDialog />
    </>
  );
}
