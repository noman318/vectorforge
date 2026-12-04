import { z } from "zod";
import { conversionOptionsSchema } from "@/lib/validation/conversion-options";
import { startConversion } from "@/server/conversions/conversion-records.service";
import { apiError } from "@/server/http/api-response";

const startConversionSchema = z.object({
  conversionId: z.string().min(1),
  options: conversionOptionsSchema,
});

/** Queues an uploaded file for conversion with the given options. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_REQUEST", "Expected a JSON body.");
  }

  const parsed = startConversionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "INVALID_REQUEST", z.prettifyError(parsed.error));
  }

  try {
    const result = await startConversion(parsed.data.conversionId, parsed.data.options);
    if (result.ok) {
      return Response.json({ conversion: result.conversion }, { status: 202 });
    }
    switch (result.reason) {
      case "not_found":
        return apiError(404, "NOT_FOUND", "Conversion not found.");
      case "not_startable":
        return apiError(
          409,
          "NOT_STARTABLE",
          "This conversion is already queued, running or completed.",
        );
      case "queue_unavailable":
        return apiError(
          503,
          "QUEUE_UNAVAILABLE",
          "The conversion queue is unavailable. Try again shortly.",
        );
    }
  } catch (error) {
    console.error("Failed to start conversion", error);
    return apiError(500, "INTERNAL_ERROR", "The conversion could not be started.");
  }
}
