import Link from "next/link";
import { ArrowRight } from "lucide-react";

const RASTER_FORMATS = ["PNG", "JPEG", "WebP", "BMP"];
const PLANNED_FORMATS = ["SVG import", "PDF", "EPS", "AI (compatible)", "Figma"];

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-16">
      <p className="font-mono text-xs uppercase tracking-wider text-vf-text-tertiary">
        VectorForge
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance">
        Convert raster images into editable vector graphics.
      </h1>
      <p className="mt-4 max-w-xl text-vf-text-secondary">
        Trace bitmaps into real SVG paths, not an image wrapped in an SVG
        file, then edit colours, shapes and layers before exporting.
      </p>

      <div className="mt-8">
        <Link
          href="/convert"
          className="inline-flex h-10 items-center gap-2 rounded-vf-sm bg-vf-accent px-4 text-sm font-medium text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          Open workspace
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>

      <dl className="mt-12 grid gap-6 border-t border-vf-border pt-6 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium">Raster input</dt>
          <dd className="mt-1 text-vf-text-secondary">
            {RASTER_FORMATS.join(", ")}
          </dd>
        </div>
        <div>
          <dt className="font-medium">Planned</dt>
          <dd className="mt-1 text-vf-text-secondary">
            {PLANNED_FORMATS.join(", ")}
          </dd>
        </div>
      </dl>
    </main>
  );
}
