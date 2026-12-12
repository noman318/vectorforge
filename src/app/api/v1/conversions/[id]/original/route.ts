import { authenticate } from "@/server/auth/session";
import { getConversionOriginal } from "@/server/conversions/conversion-records.service";
import { apiError } from "@/server/http/api-response";

/**
 * Returns the original uploaded image, used by the editor's before/after
 * comparison. The MIME type comes from server-side format detection, never
 * from the client.
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/v1/conversions/[id]/original">,
) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;

  try {
    const result = await getConversionOriginal(id, auth.id);
    if (!result.ok) return apiError(404, "NOT_FOUND", "Original image not found.");

    return new Response(new Uint8Array(result.data), {
      headers: {
        "Content-Type": result.mimeType,
        "Content-Length": String(result.data.length),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    console.error("Failed to load original image", error);
    return apiError(500, "INTERNAL_ERROR", "The original image could not be loaded.");
  }
}
