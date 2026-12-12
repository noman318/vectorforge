"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Loader2 } from "lucide-react";

export interface ExportMenuItem {
  id: string;
  label: string;
  hint?: string;
}

/**
 * Dropdown of export options. Closes on selection, Escape or an outside
 * click. `onSelect` may be async; the trigger shows a spinner meanwhile.
 */
export function ExportMenu({
  items,
  onSelect,
  label,
  triggerClassName,
  children,
}: {
  items: readonly ExportMenuItem[];
  onSelect: (id: string) => Promise<void> | void;
  /** Accessible label of the trigger. */
  label: string;
  triggerClassName: string;
  /** Visible trigger content. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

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

  async function choose(id: string) {
    setOpen(false);
    setBusy(true);
    try {
      await onSelect(id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={busy}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={label}
        className={triggerClassName}
      >
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : children}
        <ChevronDown aria-hidden className="size-3.5" />
      </button>
      {open && (
        <ul
          id={menuId}
          role="menu"
          className="absolute top-full right-0 z-20 mt-1 w-52 rounded-vf-md border border-vf-border bg-vf-surface py-1 shadow-vf-popover"
        >
          {items.map((item) => (
            <li key={item.id} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => void choose(item.id)}
                className="flex w-full flex-col items-start px-3 py-1.5 text-left text-sm text-vf-text transition-colors hover:bg-vf-surface-muted focus-visible:bg-vf-surface-muted focus-visible:outline-none"
              >
                {item.label}
                {item.hint && <span className="text-xs text-vf-text-tertiary">{item.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
