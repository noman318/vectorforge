"use client";

import { useEffect, useId } from "react";
import { X } from "lucide-react";
import type { TooltipRenderProps } from "react-joyride";

/**
 * Tour step card, styled with the VectorForge theme instead of Joyride's
 * defaults. The ✕ button and Esc skip the rest of the tour; Left/Right move
 * between steps.
 */
export function TourTooltip({
  step,
  index,
  size,
  isLastStep,
  backProps,
  primaryProps,
  skipProps,
  tooltipProps,
  controls,
}: TooltipRenderProps) {
  const titleId = useId();
  const bodyId = useId();
  // Beside a target the card shares the row with it (e.g. the sidebar on a
  // phone), so it must leave room for the target as well as the screen edge.
  const isBeside = /^(left|right)/.test(step.placement);

  // Esc skips the tour; Left/Right go back and forward.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") controls.skip("button_skip");
      else if (event.key === "ArrowRight") controls.next("keyboard");
      else if (event.key === "ArrowLeft" && index > 0) controls.prev("keyboard");
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Capture phase, so page shortcuts (e.g. the editor's Esc) don't also run.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [controls, index]);

  return (
    <div
      {...tooltipProps}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      data-tour-tooltip=""
      className={`${isBeside ? "w-[min(22rem,calc(100vw-6rem))]" : "w-[min(22rem,calc(100vw-2rem))]"} rounded-vf-md border border-vf-border bg-vf-surface text-vf-text shadow-vf-popover`}
    >
      <div className="flex items-start gap-3 px-4 pt-4">
        <h2 id={titleId} className="flex-1 text-sm font-semibold">
          {step.title}
        </h2>
        <button
          type="button"
          {...skipProps}
          aria-label="Close tour"
          title="Close tour (Esc)"
          className="-mt-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-vf-sm text-vf-text-tertiary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <p id={bodyId} className="px-4 pt-1.5 text-sm leading-relaxed text-vf-text-secondary">
        {step.content}
      </p>
      <div className="mt-4 flex items-center gap-2 border-t border-vf-border px-4 py-3">
        <span className="font-mono text-xs tabular-nums text-vf-text-tertiary" aria-label={`Step ${index + 1} of ${size}`}>
          {index + 1}/{size}
        </span>
        {!isLastStep && (
          <button
            type="button"
            {...skipProps}
            aria-label="Skip tour"
            title="Skip tour"
            className="ml-1 rounded-vf-sm px-1.5 py-1 text-xs text-vf-text-secondary transition-colors hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
          >
            Skip tour
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {index > 0 && (
            <button
              type="button"
              {...backProps}
              aria-label="Previous step"
              title="Previous step"
              className="h-8 rounded-vf-sm border border-vf-border px-3 text-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
            >
              Back
            </button>
          )}
          <button
            type="button"
            {...primaryProps}
            aria-label={isLastStep ? "Finish tour" : "Next step"}
            title={isLastStep ? "Finish tour" : "Next step"}
            className="h-8 rounded-vf-sm bg-vf-accent px-3 text-sm font-medium text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
          >
            {isLastStep ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
