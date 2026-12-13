"use client";

import { useId, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { CONVERSION_PRESETS, PRESET_ORDER } from "@/lib/config/conversion-presets";
import { EXPORT_FORMAT_LABELS, EXPORT_FORMATS } from "@/types/export";
import {
  PNG_SCALES,
  usePreferencesStore,
  type PreferencesStore,
} from "@/store/preferences.store";
import { useShallow } from "zustand/react/shallow";

function Section({
  title,
  description,
  tour,
  children,
}: {
  title: string;
  description: string;
  /** `data-tour` target for the Settings tour. */
  tour?: string;
  children: ReactNode;
}) {
  return (
    <section data-tour={tour} className="grid gap-4 border-b border-vf-border py-6 last:border-b-0 md:grid-cols-[14rem_1fr] md:gap-8">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="mt-1 text-xs text-vf-text-secondary">{description}</p>
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

/** Radio group styled as a segmented control. */
function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-2 inline-flex flex-wrap rounded-vf-sm border border-vf-border bg-vf-surface-muted p-0.5">
        {options.map((option) => (
          <label
            key={String(option.value)}
            className="cursor-pointer rounded-sm px-3 py-1 text-sm text-vf-text-secondary transition-colors has-checked:bg-vf-surface has-checked:text-vf-text has-checked:shadow-vf-panel has-focus-visible:outline-2 has-focus-visible:outline-vf-accent hover:text-vf-text"
          >
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="mt-0.5 size-4 cursor-pointer accent-vf-accent"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-vf-text-secondary">{description}</span>
      </span>
    </label>
  );
}

const selectForm = (state: PreferencesStore) => ({
  defaultMode: state.defaultMode,
  showAdvancedByDefault: state.showAdvancedByDefault,
  editorInitialZoom: state.editorInitialZoom,
  showCheckerboard: state.showCheckerboard,
  defaultExportFormat: state.defaultExportFormat,
  pngScale: state.pngScale,
});

export function PreferencesForm() {
  // useShallow: the selector builds a new object on every call.
  const prefs = usePreferencesStore(useShallow(selectForm));
  const { update, reset } = usePreferencesStore.getState();
  const modeSelectId = useId();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 md:px-6">
      <Section title="Conversion" tour="settings-conversion" description="Defaults for new conversions on the Convert page.">
        <div>
          <label htmlFor={modeSelectId} className="text-sm font-medium">
            Default mode
          </label>
          <select
            id={modeSelectId}
            value={prefs.defaultMode}
            onChange={(event) =>
              update({ defaultMode: event.currentTarget.value as PreferencesStore["defaultMode"] })
            }
            className="mt-2 block h-9 w-full max-w-xs rounded-vf-sm border border-vf-border bg-vf-surface px-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
          >
            {PRESET_ORDER.map((mode) => (
              <option key={mode} value={mode}>
                {CONVERSION_PRESETS[mode].label} — {CONVERSION_PRESETS[mode].description}
              </option>
            ))}
          </select>
        </div>
        <Toggle
          label="Open advanced settings by default"
          description="Show the colour, detail and smoothing controls without expanding them first."
          checked={prefs.showAdvancedByDefault}
          onChange={(showAdvancedByDefault) => update({ showAdvancedByDefault })}
        />
      </Section>

      <Section title="Editor" tour="settings-editor" description="How documents open in the SVG editor.">
        <Segmented
          label="Initial zoom"
          value={prefs.editorInitialZoom}
          options={[
            { value: "fit", label: "Fit to screen" },
            { value: "actual", label: "Actual size" },
          ]}
          onChange={(editorInitialZoom) => update({ editorInitialZoom })}
        />
        <Toggle
          label="Show transparency checkerboard"
          description="Draw a checkerboard behind the document so transparent areas are visible."
          checked={prefs.showCheckerboard}
          onChange={(showCheckerboard) => update({ showCheckerboard })}
        />
      </Section>

      <Section title="Export" tour="settings-export" description="Used by the editor's Export button and Ctrl/⌘ + E.">
        <Segmented
          label="Default format"
          value={prefs.defaultExportFormat}
          options={EXPORT_FORMATS.map((format) => ({ value: format, label: EXPORT_FORMAT_LABELS[format] }))}
          onChange={(defaultExportFormat) => update({ defaultExportFormat })}
        />
        <Segmented
          label="PNG size"
          value={prefs.pngScale}
          options={PNG_SCALES.map((scale) => ({ value: scale, label: `${scale}×` }))}
          onChange={(pngScale) => update({ pngScale })}
        />
      </Section>

      <div className="flex flex-col items-start gap-3 border-t border-vf-border py-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-vf-text-secondary">
          Changes save automatically and are stored in this browser only.
        </p>
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-8 items-center gap-1.5 rounded-vf-sm border border-vf-border px-3 text-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
        >
          <RotateCcw aria-hidden className="size-3.5" />
          Reset to defaults
        </button>
      </div>
    </div>
  );
}
