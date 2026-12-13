"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { CircleHelp, Keyboard, PlayCircle } from "lucide-react";
import { useOnboardingStore } from "@/features/onboarding/store/onboarding.store";
import { TOURS, toursForPath } from "@/features/onboarding/tours";

const itemClass =
  "flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-vf-text transition-colors hover:bg-vf-surface-muted focus-visible:bg-vf-surface-muted focus-visible:outline-none";

/**
 * Help button in the sidebar: replays the tours for the current page and
 * opens the keyboard shortcuts. Uses the pathname, so it must render inside
 * <Suspense> (dynamic routes such as /editor/[jobId]).
 */
export function HelpMenu({ isCollapsed }: { isCollapsed: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const tours = toursForPath(pathname);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function run(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div ref={rootRef} className="relative">
      <HelpButton
        isCollapsed={isCollapsed}
        open={open}
        menuId={menuId}
        onClick={() => setOpen((value) => !value)}
      />
      {open && (
        <ul
          id={menuId}
          role="menu"
          aria-label="Help"
          className="absolute bottom-0 left-full z-30 ml-2 w-60 rounded-vf-md border border-vf-border bg-vf-surface py-1 shadow-vf-popover"
        >
          {tours.map((id) => (
            <li key={id} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => run(() => useOnboardingStore.getState().startTour(id))}
                className={itemClass}
              >
                <PlayCircle aria-hidden className="size-4 text-vf-text-tertiary" />
                {TOURS[id].label}
              </button>
            </li>
          ))}
          {tours.length > 0 && <li role="separator" className="my-1 border-t border-vf-border" />}
          <li role="none">
            <button
              type="button"
              role="menuitem"
              onClick={() => run(() => useOnboardingStore.getState().setShortcutsOpen(true))}
              className={itemClass}
            >
              <Keyboard aria-hidden className="size-4 text-vf-text-tertiary" />
              <span className="flex-1">Keyboard shortcuts</span>
              <kbd className="font-mono text-xs text-vf-text-tertiary">?</kbd>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

/** The trigger alone, also used as the Suspense fallback (without a menu). */
export function HelpButton({
  isCollapsed,
  open = false,
  menuId,
  onClick,
}: {
  isCollapsed: boolean;
  open?: boolean;
  menuId?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-tour="help"
      aria-label="Help"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      title="Help: tours and keyboard shortcuts"
      className="flex h-9 w-full items-center gap-3 rounded-vf-sm px-2.5 text-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent aria-expanded:bg-vf-surface-muted aria-expanded:text-vf-text"
    >
      <CircleHelp aria-hidden className="size-4 shrink-0" />
      <span className={isCollapsed ? "sr-only" : "sr-only md:not-sr-only"}>Help</span>
    </button>
  );
}
