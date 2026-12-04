"use client";

import { useEffect } from "react";

export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="text-center">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-1 text-sm text-vf-text-secondary">
          An unexpected error occurred while rendering this page.
        </p>
        <button
          type="button"
          onClick={retry}
          className="mt-4 h-9 rounded-vf-sm border border-vf-border-strong bg-vf-surface px-3 text-sm font-medium transition-colors hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
