"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { SHORTCUT_GROUPS } from "@/features/onboarding/shortcuts";
import { selectShortcutsOpen, useOnboardingStore } from "@/features/onboarding/store/onboarding.store";

/**
 * Keyboard shortcuts reference, opened with ? or from Help. A native modal
 * <dialog> provides the focus trap, Esc to close and the inert background.
 */
export function ShortcutsDialog() {
  const open = useOnboardingStore(selectShortcutsOpen);
  const setShortcutsOpen = useOnboardingStore((s) => s.setShortcutsOpen);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Esc and close() both fire `close`; keep the store in step.
      onClose={() => setShortcutsOpen(false)}
      onClick={(event) => {
        // A click on the backdrop targets the dialog element itself.
        if (event.target === event.currentTarget) setShortcutsOpen(false);
      }}
      className="m-auto max-h-[min(40rem,calc(100dvh-2rem))] w-[min(40rem,calc(100vw-2rem))] overflow-hidden rounded-vf-lg border border-vf-border bg-vf-surface p-0 text-vf-text shadow-vf-popover backdrop:bg-vf-text/40"
    >
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex items-center justify-between border-b border-vf-border px-5 py-3">
          <h2 id={titleId} className="text-sm font-semibold">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            aria-label="Close"
            title="Close (Esc)"
            className="flex size-8 items-center justify-center rounded-vf-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
          >
            <X aria-hidden className="size-4" />
          </button>
        </header>
        <div className="grid gap-6 overflow-y-auto px-5 py-4 sm:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="text-xs font-medium text-vf-text-secondary">{group.title}</h3>
              {group.note && <p className="text-xs text-vf-text-tertiary">{group.note}</p>}
              <dl className="mt-2 flex flex-col gap-1.5">
                {group.items.map((item) => (
                  <div key={`${item.keys.join("+")}:${item.action}`} className="flex items-baseline justify-between gap-3">
                    <dt className="text-sm">{item.action}</dt>
                    <dd className="flex shrink-0 items-center gap-1">
                      {item.keys.map((key) => (
                        <kbd
                          key={key}
                          className="rounded-sm border border-vf-border bg-vf-surface-muted px-1.5 py-0.5 font-mono text-xs text-vf-text-secondary"
                        >
                          {key}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}
