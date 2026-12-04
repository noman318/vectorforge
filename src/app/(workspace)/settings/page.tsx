import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/feedback/empty-state";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <EmptyState
        icon={Settings}
        title="No settings yet"
        description="Default conversion presets and editor preferences will be configurable here."
      />
    </>
  );
}
