import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page-header";
import { FigmaConnection } from "@/features/figma/components/figma-connection";
import { AutoStartTour } from "@/features/onboarding/components/auto-start-tour";
import { TourSettings } from "@/features/onboarding/components/tour-settings";
import { PreferencesForm } from "@/features/settings/components/preferences-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <AutoStartTour id="settings" />
      <PageHeader title="Settings" description="Defaults for conversion, editing and export" />
      <PreferencesForm />
      <div className="mx-auto w-full max-w-3xl px-4 md:px-6">
        <FigmaConnection />
        <TourSettings />
      </div>
    </>
  );
}
