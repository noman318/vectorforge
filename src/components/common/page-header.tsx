interface PageHeaderProps {
  title: string;
  description?: string;
}

export function PageHeader({ title, description }: PageHeaderProps) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-vf-border bg-vf-surface px-6">
      <h1 className="text-sm font-semibold">{title}</h1>
      {description && (
        <p className="truncate text-sm text-vf-text-secondary">{description}</p>
      )}
    </header>
  );
}
