import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page-header";
import { FigmaConnection } from "@/features/figma/components/figma-connection";
import { PreferencesForm } from "@/features/settings/components/preferences-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Defaults for conversion, editing and export" />
      <PreferencesForm />
      <div className="mx-auto w-full max-w-3xl px-4 md:px-6">
        <FigmaConnection />
      </div>
    </>
  );
}
