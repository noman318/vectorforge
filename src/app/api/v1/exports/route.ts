import { authenticate } from "@/server/auth/session";
import { z } from "zod";
import { EXPORT_LIMITS } from "@/lib/config/limits";
import { sanitizeSvgMarkup, UnsafeSvgError } from "@/server/conversion/sanitize/svg-sanitizer";
import { getConversionResult } from "@/server/conversions/conversion-records.service";
import { createExport, ExportError } from "@/server/exports/export.service";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { apiError } from "@/server/http/api-response";
import { EXPORT_FORMATS } from "@/types/export";

const exportRequestSchema = z.object({
  format: z.enum(EXPORT_FORMATS),
  /** PNG width in px; capped by EXPORT_LIMITS.maxPngEdgePx. */
  width: z.number().int().min(1).max(EXPORT_LIMITS.maxPngEdgePx).optional(),
  /** Base name for the download, without extension. */
  filename: z.string().max(200).optional(),
  source: z.discriminatedUnion("type", [
    z.object({ type: z.literal("conversion"), conversionId: z.string().min(1) }),
    z.object({ type: z.literal("markup"), svg: z.string().min(1).max(EXPORT_LIMITS.maxMarkupBytes) }),
  ]),
});

function safeFilename(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  return cleaned || "vectorforge";
}

/**
 * Exports a stored conversion or SVG markup sent by the editor as SVG,
 * minified SVG or PNG. Markup is sanitised before it is optimised or
 * rendered.
 */
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const limited = await enforceRateLimit("exports", auth.id);
  if (limited) return limited;

  const contentLength = Number(request.headers.get("content-length"));
  if (contentLength > EXPORT_LIMITS.maxMarkupBytes + 64 * 1024) {
    return apiError(413, "TOO_LARGE", "The document is too large to export.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_REQUEST", "Expected a JSON body.");
  }
  const parsed = exportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "INVALID_REQUEST", z.prettifyError(parsed.error));
  }
  const { format, width, source } = parsed.data;

  try {
    let svg: string;
    let baseName = parsed.data.filename;
    if (source.type === "conversion") {
      const result = await getConversionResult(source.conversionId, auth.id);
      if (!result.ok) {
        return result.reason === "not_found"
          ? apiError(404, "NOT_FOUND", "Conversion result not found.")
          : apiError(409, "NOT_READY", "The conversion has not completed.");
      }
      svg = result.svg.toString("utf8");
      baseName ??= result.filename.replace(/\.svg$/i, "");
    } else {
      svg = (await sanitizeSvgMarkup(source.svg)).svg;
    }

    const file = await createExport({ svg, format, pngWidth: width });
    const filename = `${safeFilename(baseName ?? "vectorforge")}${format === "svg-min" ? ".min" : ""}.${file.extension}`;

    return new Response(new Uint8Array(file.data), {
      headers: {
        "Content-Type": file.contentType,
        "Content-Length": String(file.data.length),
        "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof UnsafeSvgError || error instanceof ExportError) {
      return apiError(422, "INVALID_SVG", error.message);
    }
    console.error("Export failed", error);
    return apiError(500, "INTERNAL_ERROR", "The export could not be created.");
  }
}
