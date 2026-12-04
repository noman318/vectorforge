import type { Metadata } from "next";
import { ImageUp } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/feedback/empty-state";

export const metadata: Metadata = { title: "Convert" };

export default function ConvertPage() {
  return (
    <>
      <PageHeader
        title="Convert"
        description="Turn raster images into editable SVG"
      />
      <EmptyState
        icon={ImageUp}
        title="Uploading is not available yet"
        description="PNG, JPEG, WebP and BMP upload is under development. This page will accept files once the upload pipeline is in place."
      />
    </>
  );
}
