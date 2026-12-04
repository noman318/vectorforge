import { cancelConversion } from "@/server/conversions/conversion-records.service";
import { apiError } from "@/server/http/api-response";

/** Cancels a queued or running conversion. */
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/v1/conversions/[id]/cancel">,
) {
  const { id } = await ctx.params;

  try {
    const result = await cancelConversion(id);
    if (result.ok) return Response.json({ conversion: result.conversion });

    return result.reason === "not_found"
      ? apiError(404, "NOT_FOUND", "Conversion not found.")
      : apiError(409, "NOT_CANCELLABLE", "Only queued or running conversions can be cancelled.");
  } catch (error) {
    console.error("Failed to cancel conversion", error);
    return apiError(500, "INTERNAL_ERROR", "The conversion could not be cancelled.");
  }
}
