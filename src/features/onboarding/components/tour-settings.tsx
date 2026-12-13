"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { useOnboardingStore } from "@/features/onboarding/store/onboarding.store";

/** Settings section that makes every guided tour start again automatically. */
export function TourSettings() {
  const resetTours = useOnboardingStore((s) => s.resetTours);
  const [done, setDone] = useState(false);

  return (
    <section className="grid gap-4 border-t border-vf-border py-6 md:grid-cols-[14rem_1fr] md:gap-8">
      <div>
        <h2 className="text-sm font-medium">Guided tours</h2>
        <p className="mt-1 text-xs text-vf-text-secondary">
          Short tours explain each page the first time you open it. Replay one any time from Help.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            resetTours();
            setDone(true);
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-vf-sm border border-vf-border px-3 text-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
        >
          <RotateCcw aria-hidden className="size-3.5" />
          Show tours again
        </button>
        <p role="status" className="text-xs text-vf-text-secondary">
          {done ? "Tours will start again as you visit each page." : ""}
        </p>
      </div>
    </section>
  );
}
