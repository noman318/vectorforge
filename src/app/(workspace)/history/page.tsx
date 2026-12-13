import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, FileText, History, Loader2, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { LocalTime } from "@/components/common/local-time";
import { EmptyState } from "@/components/feedback/empty-state";
import { CONVERSION_PRESETS } from "@/lib/config/conversion-presets";
import { formatBytes } from "@/lib/format";
import { STATUS_DISPLAY } from "@/features/conversion/conversion-status";
import { HistoryRowActions } from "@/features/history/components/history-row-actions";
import { AutoStartTour } from "@/features/onboarding/components/auto-start-tour";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { listConversions } from "@/server/conversions/conversion-records.service";
import {
  CONVERSION_STATUSES,
  isDocumentFormat,
  type ConversionDto,
  type ConversionStatus,
} from "@/types/conversion";

export const metadata: Metadata = { title: "History" };

const FILTERS: readonly { label: string; status?: ConversionStatus }[] = [
  { label: "All" },
  { label: "Completed", status: "COMPLETED" },
  { label: "Failed", status: "FAILED" },
  { label: "Cancelled", status: "CANCELLED" },
  { label: "Not converted", status: "UPLOADED" },
];

type SearchParams = Record<string, string | string[] | undefined>;

function parseQuery(searchParams: SearchParams) {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const page = Number.parseInt(first(searchParams.page) ?? "1", 10);
  const statusParam = first(searchParams.status)?.toUpperCase();
  const status = CONVERSION_STATUSES.find((value) => value === statusParam);
  return { page: Number.isFinite(page) && page > 0 ? page : 1, status };
}

function historyHref(page: number, status?: ConversionStatus) {
  const params = new URLSearchParams();
  if (status) params.set("status", status.toLowerCase());
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/history?${query}` : "/history";
}

function Thumbnail({ conversion }: { conversion: ConversionDto }) {
  const id = encodeURIComponent(conversion.id);
  const { format } = conversion.originalFile;
  // Browsers cannot render PDF, EPS or AI in an <img>.
  const previewable = conversion.status === "COMPLETED" || !["pdf", "eps", "ai"].includes(format);
  const src =
    conversion.status === "COMPLETED"
      ? `/api/v1/conversions/${id}/result?disposition=inline`
      : `/api/v1/conversions/${id}/original`;
  return (
    <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-vf-sm border border-vf-border bg-vf-surface-muted">
      {previewable ? (
        // Private API responses; next/image cannot optimise them.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className="size-full object-contain" />
      ) : (
        <FileText aria-hidden className="size-5 text-vf-text-tertiary" />
      )}
    </div>
  );
}

function HistoryRow({ conversion }: { conversion: ConversionDto }) {
  const status = STATUS_DISPLAY[conversion.status];
  const { format, size } = conversion.originalFile;
  // Documents learn their size on import; fall back to the output size.
  const width = conversion.originalFile.width ?? conversion.output?.width ?? null;
  const height = conversion.originalFile.height ?? conversion.output?.height ?? null;
  const mode = isDocumentFormat(format)
    ? "Import"
    : conversion.options
      ? CONVERSION_PRESETS[conversion.options.mode].label
      : null;

  return (
    // Wraps the actions onto their own line when the row is too narrow (phones).
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3" data-tour="history-row">
      <Thumbnail conversion={conversion} />
      <div className="min-w-0 flex-1 basis-48">
        <div className="flex items-baseline gap-2">
          <p className="truncate text-sm font-medium" title={conversion.originalFile.filename}>
            {conversion.originalFile.filename}
          </p>
          <span className={`shrink-0 text-xs ${status.className}`}>{status.label}</span>
        </div>
        <p className="mt-0.5 text-xs text-vf-text-secondary">
          {width !== null && height !== null && (
            <>
              <span className="font-mono tabular-nums">
                {Math.round(width)} × {Math.round(height)} px
              </span>
              {" · "}
            </>
          )}
          {format.toUpperCase()} <span className="font-mono tabular-nums">{formatBytes(size)}</span>
          {mode && ` · ${mode}`}
          {conversion.output && (
            <>
              {" → "}
              <span className="font-mono tabular-nums">{formatBytes(conversion.output.size)}</span> SVG
            </>
          )}
        </p>
        {conversion.status === "FAILED" && conversion.error && (
          <p className="mt-0.5 text-xs text-vf-danger">{conversion.error.message}</p>
        )}
        {conversion.warnings.map((warning) => (
          <p key={warning} className="mt-0.5 flex items-start gap-1 text-xs text-vf-warning">
            <TriangleAlert aria-hidden className="mt-0.5 size-3 shrink-0" />
            {warning}
          </p>
        ))}
        <p className="mt-0.5 text-xs text-vf-text-tertiary">
          <LocalTime iso={conversion.createdAt} />
          {conversion.expiresAt && (
            <>
              {" · expires "}
              <LocalTime iso={conversion.expiresAt} relativeToNow />
            </>
          )}
        </p>
      </div>
      <HistoryRowActions conversion={conversion} />
    </li>
  );
}

async function HistoryList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/history");
  const query = parseQuery(await searchParams);
  const { conversions, page, pageCount, total } = await listConversions({ ...query, ownerId: user.id });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4 md:p-6">
      <nav aria-label="Filter by status" data-tour="history-filters" className="flex flex-wrap gap-1">
        {FILTERS.map((filter) => {
          const active = filter.status === query.status;
          return (
            <Link
              key={filter.label}
              href={historyHref(1, filter.status)}
              aria-current={active ? "page" : undefined}
              className={`rounded-vf-sm px-2.5 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent ${
                active
                  ? "bg-vf-accent-soft font-medium text-vf-accent"
                  : "text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text"
              }`}
            >
              {filter.label}
            </Link>
          );
        })}
      </nav>

      {conversions.length === 0 ? (
        <EmptyState
          icon={History}
          title={query.status ? "No conversions with this status" : "No conversions yet"}
          description="Uploads and conversions from the Convert page appear here until they expire."
        />
      ) : (
        <section
          aria-label="Conversions"
          className="rounded-vf-md border border-vf-border bg-vf-surface shadow-vf-panel"
        >
          {/* The tour explains rows, so it waits until there is one. */}
          <AutoStartTour id="history" />
          <ul className="divide-y divide-vf-border">
            {conversions.map((conversion) => (
              <HistoryRow key={conversion.id} conversion={conversion} />
            ))}
          </ul>
        </section>
      )}

      {pageCount > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between text-sm">
          <span className="text-xs text-vf-text-secondary">
            Page <span className="font-mono tabular-nums">{page}</span> of{" "}
            <span className="font-mono tabular-nums">{pageCount}</span> ·{" "}
            <span className="font-mono tabular-nums">{total}</span> conversions
          </span>
          <div className="flex gap-1">
            {page > 1 ? (
              <Link href={historyHref(page - 1, query.status)} className="inline-flex h-8 items-center gap-1 rounded-vf-sm border border-vf-border px-2 text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text">
                <ChevronLeft aria-hidden className="size-4" /> Previous
              </Link>
            ) : null}
            {page < pageCount ? (
              <Link href={historyHref(page + 1, query.status)} className="inline-flex h-8 items-center gap-1 rounded-vf-sm border border-vf-border px-2 text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text">
                Next <ChevronRight aria-hidden className="size-4" />
              </Link>
            ) : null}
          </div>
        </nav>
      )}

      <p className="text-xs text-vf-text-tertiary">
        Conversions and their files are deleted automatically 7 days after upload.
      </p>
    </div>
  );
}

export default function HistoryPage({ searchParams }: PageProps<"/history">) {
  return (
    <>
      <PageHeader title="History" description="Your uploads and conversions" />
      {/* Search params are request data under Cache Components. */}
      <Suspense
        fallback={
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-vf-text-secondary">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Loading history
          </div>
        }
      >
        <HistoryList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
