import { WorkspaceSidebar } from "@/components/navigation/workspace-sidebar";
import { OnboardingHost } from "@/features/onboarding/components/onboarding-host";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-1">
      <WorkspaceSidebar />
      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      <OnboardingHost />
    </div>
  );
}
