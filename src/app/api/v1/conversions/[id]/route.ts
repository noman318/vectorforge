import { authenticate } from "@/server/auth/session";
import { apiError } from "@/server/http/api-response";
import { deleteConversion, getConversion } from "@/server/conversions/conversion-records.service";

export async function GET(
  request: Request,
  ctx: RouteContext<"/api/v1/conversions/[id]">,
) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;

  try {
    const conversion = await getConversion(id, auth.id);
    if (!conversion) {
      return apiError(404, "NOT_FOUND", "Conversion not found.");
    }
    return Response.json({ conversion });
  } catch (error) {
    console.error("Failed to load conversion", error);
    return apiError(500, "INTERNAL_ERROR", "The conversion could not be loaded.");
  }
}

/** Deletes a conversion and its files. Refused while a job is queued or running. */
export async function DELETE(
  request: Request,
  ctx: RouteContext<"/api/v1/conversions/[id]">,
) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;

  try {
    const result = await deleteConversion(id, auth.id);
    switch (result) {
      case "deleted":
        return new Response(null, { status: 204 });
      case "not_found":
        return apiError(404, "NOT_FOUND", "Conversion not found.");
      case "not_deletable":
        return apiError(
          409,
          "NOT_DELETABLE",
          "Cancel the conversion before deleting it.",
        );
    }
  } catch (error) {
    console.error("Failed to delete conversion", error);
    return apiError(500, "INTERNAL_ERROR", "The conversion could not be deleted.");
  }
}
