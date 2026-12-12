import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page-header";
import { PreferencesForm } from "@/features/settings/components/preferences-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Defaults for conversion, editing and export" />
      <PreferencesForm />
    </>
  );
}
