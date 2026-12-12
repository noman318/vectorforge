import { z } from "zod";
import { authenticate } from "@/server/auth/session";
import { apiError } from "@/server/http/api-response";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { FigmaError } from "@/server/integrations/figma/figma.client";
import { importFromFigma } from "@/server/integrations/figma/figma.service";

const importSchema = z.object({ url: z.string().trim().min(1).max(2_000) });

const STATUS: Record<FigmaError["code"], number> = {
  BAD_LINK: 400,
  INVALID_TOKEN: 400,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  TOO_LARGE: 413,
  UNAVAILABLE: 502,
};

/**
 * Imports frames from a Figma file link as SVG documents. Each frame becomes
 * a conversion that is imported like an uploaded SVG.
 */
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const limited = await enforceRateLimit("figmaImports", auth.id);
  if (limited) return limited;

  const parsed = importSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "INVALID_REQUEST", "Paste a Figma file link.");

  try {
    return Response.json(await importFromFigma(auth.id, parsed.data.url), { status: 201 });
  } catch (error) {
    if (error instanceof FigmaError) return apiError(STATUS[error.code], error.code, error.message);
    console.error("Figma import failed", error);
    return apiError(500, "INTERNAL_ERROR", "The Figma import failed.");
  }
}
