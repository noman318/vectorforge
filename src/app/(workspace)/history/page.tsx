import type { Metadata } from "next";
import { History } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/feedback/empty-state";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage() {
  return (
    <>
      <PageHeader title="History" />
      <EmptyState
        icon={History}
        title="No conversions yet"
        description="Completed and failed conversions will be listed here."
      />
    </>
  );
}
