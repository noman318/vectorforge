import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="text-center">
        <p className="font-mono text-xs text-vf-text-tertiary">404</p>
        <h1 className="mt-2 text-lg font-semibold">Page not found</h1>
        <p className="mt-1 text-sm text-vf-text-secondary">
          The page you requested does not exist.
        </p>
        <Link
          href="/convert"
          className="mt-4 inline-block rounded-vf-sm text-sm font-medium text-vf-accent hover:text-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          Go to workspace
        </Link>
      </div>
    </main>
  );
}
