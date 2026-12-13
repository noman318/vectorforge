"use client";

import { useId, useState } from "react";
import { ChevronDown, Loader2, RotateCcw } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import {
  CONVERSION_PRESETS,
  controlsForMode,
  PRESET_ORDER,
  type NumericControl,
} from "@/lib/config/conversion-presets";
import { useConversionActions } from "@/features/conversion/hooks/use-conversion-actions";
import { AutoStartTour } from "@/features/onboarding/components/auto-start-tour";
import { selectStartableIds, useUploadStore } from "@/features/upload/store/upload.store";
import { selectDefaultMode, selectShowAdvancedByDefault, usePreferencesStore } from "@/store/preferences.store";
import type { ConversionMode, ConversionOptions } from "@/types/conversion";

function SliderField({
  control,
  value,
  onChange,
}: {
  control: NumericControl;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-medium">
          {control.label}
        </label>
        <output htmlFor={id} className="font-mono text-xs tabular-nums text-vf-text-secondary">
          {value}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={control.min}
        max={control.max}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        aria-describedby={`${id}-hint`}
        className="mt-1.5 w-full cursor-pointer accent-vf-accent"
      />
      <p id={`${id}-hint`} className="text-xs text-vf-text-tertiary">
        {control.hint}
      </p>
    </div>
  );
}

/**
 * Mode picker, advanced settings and the "Convert" button for every uploaded
 * file that has not been converted yet. Advanced controls are hidden until
 * requested and only show settings that apply to the selected mode.
 */
export function ConversionSettings() {
  // Until the user picks something on this page, follow the defaults from
  // Settings (which load from storage after mount).
  const defaultMode = usePreferencesStore(selectDefaultMode);
  const showAdvancedByDefault = usePreferencesStore(selectShowAdvancedByDefault);
  const [edited, setEdited] = useState<ConversionOptions | null>(null);
  const [advancedChoice, setAdvancedChoice] = useState<boolean | null>(null);
  const options = edited ?? CONVERSION_PRESETS[defaultMode].options;
  const showAdvanced = advancedChoice ?? showAdvancedByDefault;
  const setOptions = (
    next: ConversionOptions | ((current: ConversionOptions) => ConversionOptions),
  ) => setEdited(typeof next === "function" ? next(options) : next);
  const [isStarting, setIsStarting] = useState(false);
  const startableIds = useUploadStore(useShallow(selectStartableIds));
  const { startMany } = useConversionActions();
  const advancedId = useId();

  if (startableIds.length === 0) return null;

  const preset = CONVERSION_PRESETS[options.mode].options;
  const controls = controlsForMode(options.mode);
  const isModified = controls.numeric.some((c) => options[c.key] !== preset[c.key]) ||
    options.removeBackground !== preset.removeBackground;

  function selectMode(mode: ConversionMode) {
    // Switching modes starts from that mode's preset, discarding tweaks.
    setOptions(CONVERSION_PRESETS[mode].options);
  }

  async function handleConvert() {
    setIsStarting(true);
    try {
      await startMany(startableIds, options);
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
      <AutoStartTour id="convert" />
      <header className="border-b border-vf-border px-4 py-2.5">
        <h2 id="conversion-settings-heading" className="text-sm font-medium">
          Conversion mode
        </h2>
      </header>

      <fieldset data-tour="conversion-modes" className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">Conversion mode</legend>
        {PRESET_ORDER.map((mode) => {
          const { label, description } = CONVERSION_PRESETS[mode];
          const checked = mode === options.mode;
          return (
            <label
              key={mode}
              className={`flex cursor-pointer flex-col rounded-vf-sm border px-3 py-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-vf-accent ${
                checked
                  ? "border-vf-accent bg-vf-accent-soft"
                  : "border-vf-border hover:border-vf-border-strong hover:bg-vf-surface-muted"
              }`}
            >
              <input
                type="radio"
                name="conversion-mode"
                value={mode}
                checked={checked}
                onChange={() => selectMode(mode)}
                className="sr-only"
              />
              <span className={`text-sm font-medium ${checked ? "text-vf-accent" : ""}`}>
                {label}
              </span>
              <span className="text-xs text-vf-text-secondary">{description}</span>
            </label>
          );
        })}
      </fieldset>

      <div className="border-t border-vf-border">
        <div className="flex items-center justify-between px-4 py-2" data-tour="advanced-settings">
          <button
            type="button"
            onClick={() => setAdvancedChoice(!showAdvanced)}
            aria-expanded={showAdvanced}
            aria-controls={advancedId}
            className="-mx-2 flex h-8 items-center gap-1.5 rounded-vf-sm px-2 text-sm font-medium text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
          >
            <ChevronDown
              aria-hidden
              className={`size-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
            />
            Advanced settings
          </button>
          {isModified && (
            <button
              type="button"
              onClick={() => setOptions(preset)}
              className="flex h-8 items-center gap-1.5 rounded-vf-sm px-2 text-xs text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
            >
              <RotateCcw aria-hidden className="size-3.5" />
              Reset to preset
            </button>
          )}
        </div>

        {showAdvanced && (
          <div id={advancedId} className="grid gap-x-6 gap-y-4 px-4 pb-4 sm:grid-cols-2">
            {controls.numeric.map((control) => (
              <SliderField
                key={control.key}
                control={control}
                value={options[control.key] ?? preset[control.key] ?? control.min}
                onChange={(value) => setOptions((current) => ({ ...current, [control.key]: value }))}
              />
            ))}
            {controls.removeBackground && (
              <label className="flex cursor-pointer items-start gap-2.5 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={options.removeBackground}
                  onChange={(event) => {
                    const removeBackground = event.currentTarget.checked;
                    setOptions((current) => ({ ...current, removeBackground }));
                  }}
                  className="mt-0.5 size-4 cursor-pointer accent-vf-accent"
                />
                <span>
                  <span className="block text-sm font-medium">Remove background</span>
                  <span className="block text-xs text-vf-text-tertiary">
                    Makes the colour touching the image edges transparent
                  </span>
                </span>
              </label>
            )}
          </div>
        )}
      </div>

      <footer className="flex items-center justify-end border-t border-vf-border px-4 py-3">
        <button
          type="button"
          onClick={handleConvert}
          data-tour="convert-button"
          disabled={isStarting}
          className="inline-flex h-9 items-center gap-2 rounded-vf-sm bg-vf-accent px-4 text-sm font-medium text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isStarting && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {count === 1 ? "Convert 1 file" : `Convert ${count} files`}
        </button>
      </footer>
    </section>
  );
}
