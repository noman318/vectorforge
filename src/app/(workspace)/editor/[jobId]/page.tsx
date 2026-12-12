import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FileClock, Loader2 } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { EditorWorkspace } from "@/features/editor/components/editor-workspace";
import { getCurrentUser } from "@/server/auth/session";
import { getConversion } from "@/server/conversions/conversion-records.service";

export const metadata: Metadata = { title: "Editor" };

async function EditorLoader({ jobId }: { jobId: string }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/editor/${jobId}`)}`);
  // Another user's conversion is reported exactly like a missing one.
  const conversion = await getConversion(jobId, user.id);
  if (!conversion) notFound();

  if (conversion.status !== "COMPLETED") {
    return (
      <div className="flex flex-1 flex-col">
        <EmptyState
          icon={FileClock}
          title="Nothing to edit yet"
          description={`This conversion is ${conversion.status.toLowerCase()}. Only completed conversions can be opened in the editor.`}
        />
        <Link
          href="/convert"
          className="mx-auto -mt-4 mb-12 text-sm font-medium text-vf-accent hover:text-vf-accent-hover"
        >
          Back to Convert
        </Link>
      </div>
    );
  }

  return <EditorWorkspace conversion={conversion} />;
}

export default function EditorPage({ params }: PageProps<"/editor/[jobId]">) {
  // Params are request data under Cache Components, so they are read inside
  // a Suspense boundary.
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-vf-text-secondary">
          <Loader2 aria-hidden className="size-4 animate-spin" />
          Opening editor
        </div>
      }
    >
      {params.then(({ jobId }) => (
        <EditorLoader jobId={jobId} />
      ))}
    </Suspense>
  );
}
