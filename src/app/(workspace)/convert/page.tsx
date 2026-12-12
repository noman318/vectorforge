import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page-header";
import { UploadPanel } from "@/features/upload/components/upload-panel";

export const metadata: Metadata = { title: "Convert" };

export default function ConvertPage() {
  return (
    <>
      <PageHeader
        title="Convert"
        description="Convert images or import vector documents"
      />
      <UploadPanel />
    </>
  );
}
