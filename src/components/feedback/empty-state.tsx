import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
}

export function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center text-center">
        <Icon aria-hidden className="mb-3 size-6 text-vf-text-tertiary" />
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="mt-1 text-sm text-vf-text-secondary">{description}</p>
      </div>
    </div>
  );
}
