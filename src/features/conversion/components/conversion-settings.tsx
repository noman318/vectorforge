"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { CONVERSION_PRESETS, PRESET_ORDER } from "@/lib/config/conversion-presets";
import { useConversionActions } from "@/features/conversion/hooks/use-conversion-actions";
import { selectStartableIds, useUploadStore } from "@/features/upload/store/upload.store";
import type { ConversionMode } from "@/types/conversion";

/**
 * Mode picker and "Convert" button for every uploaded file that has not been
 * converted yet. Advanced per-engine settings arrive with the engines in
 * Phase 3; until then each mode uses its preset.
 */
export function ConversionSettings() {
  const [mode, setMode] = useState<ConversionMode>("logo");
  const [isStarting, setIsStarting] = useState(false);
  const startableIds = useUploadStore(useShallow(selectStartableIds));
  const { startMany } = useConversionActions();

  if (startableIds.length === 0) return null;

  async function handleConvert() {
    setIsStarting(true);
    try {
      await startMany(startableIds, CONVERSION_PRESETS[mode].options);
    } finally {
      setIsStarting(false);
    }
  }

  const count = startableIds.length;

  return (
    <section
      aria-labelledby="conversion-settings-heading"
      className="rounded-vf-md border border-vf-border bg-vf-surface shadow-vf-panel"
    >
      <header className="border-b border-vf-border px-4 py-2.5">
        <h2 id="conversion-settings-heading" className="text-sm font-medium">
          Conversion mode
        </h2>
      </header>

      <fieldset className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">Conversion mode</legend>
        {PRESET_ORDER.map((presetMode) => {
          const preset = CONVERSION_PRESETS[presetMode];
          const checked = presetMode === mode;
          return (
            <label
              key={presetMode}
              className={`flex cursor-pointer flex-col rounded-vf-sm border px-3 py-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-vf-accent ${
                checked
                  ? "border-vf-accent bg-vf-accent-soft"
                  : "border-vf-border hover:border-vf-border-strong hover:bg-vf-surface-muted"
              }`}
            >
              <input
                type="radio"
                name="conversion-mode"
                value={presetMode}
                checked={checked}
                onChange={() => setMode(presetMode)}
                className="sr-only"
              />
              <span className={`text-sm font-medium ${checked ? "text-vf-accent" : ""}`}>
                {preset.label}
              </span>
              <span className="text-xs text-vf-text-secondary">{preset.description}</span>
            </label>
          );
        })}
      </fieldset>

      <footer className="flex items-center justify-end border-t border-vf-border px-4 py-3">
        <button
          type="button"
          onClick={handleConvert}
          disabled={isStarting}
          className="inline-flex h-9 items-center gap-2 rounded-vf-sm bg-vf-accent px-4 text-sm font-medium text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isStarting && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {count === 1 ? "Convert 1 file" : `Convert ${count} files`}
        </button>
      </footer>
    </section>
  );
}
