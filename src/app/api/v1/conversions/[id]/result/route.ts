import { authenticate } from "@/server/auth/session";
import { getConversionResult } from "@/server/conversions/conversion-records.service";
import { apiError } from "@/server/http/api-response";

/**
 * Returns the SVG of a completed conversion as a download.
 *
 * Output is sanitised by the worker, and these headers add defence in depth:
 * the CSP blocks scripts if the file is opened directly, and `nosniff` stops
 * browsers from reinterpreting it as another type.
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/v1/conversions/[id]/result">,
) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;

  try {
    const result = await getConversionResult(id, auth.id);
    if (!result.ok) {
      return result.reason === "not_found"
        ? apiError(404, "NOT_FOUND", "Conversion result not found.")
        : apiError(409, "NOT_READY", "The conversion has not completed.");
    }

    const inline = new URL(request.url).searchParams.get("disposition") === "inline";
    const filename = result.filename.replace(/["\\\r\n]/g, "_");

    return new Response(new Uint8Array(result.svg), {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Content-Length": String(result.svg.length),
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Failed to load conversion result", error);
    return apiError(500, "INTERNAL_ERROR", "The result could not be loaded.");
  }
}
