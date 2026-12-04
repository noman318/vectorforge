import { apiError } from "@/server/http/api-response";
import { deleteUpload, getConversion } from "@/server/uploads/upload.service";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/v1/conversions/[id]">,
) {
  const { id } = await ctx.params;

  try {
    const conversion = await getConversion(id);
    if (!conversion) {
      return apiError(404, "NOT_FOUND", "Conversion not found.");
    }
    return Response.json({ conversion });
  } catch (error) {
    console.error("Failed to load conversion", error);
    return apiError(500, "INTERNAL_ERROR", "The conversion could not be loaded.");
  }
}

/** Removes an upload that has not started processing. */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/v1/conversions/[id]">,
) {
  const { id } = await ctx.params;

  try {
    const result = await deleteUpload(id);
    switch (result) {
      case "deleted":
        return new Response(null, { status: 204 });
      case "not_found":
        return apiError(404, "NOT_FOUND", "Conversion not found.");
      case "not_deletable":
        return apiError(
          409,
          "NOT_DELETABLE",
          "Only uploads that have not started processing can be removed.",
        );
    }
  } catch (error) {
    console.error("Failed to delete conversion", error);
    return apiError(500, "INTERNAL_ERROR", "The conversion could not be deleted.");
  }
}
