import { z } from "zod";
import { authenticate } from "@/server/auth/session";
import { apiError } from "@/server/http/api-response";
import { FigmaError } from "@/server/integrations/figma/figma.client";
import { connectFigma, disconnectFigma, getFigmaStatus } from "@/server/integrations/figma/figma.service";
import { isSecretBoxConfigured } from "@/server/security/secret-box";

const connectSchema = z.object({
  /** Figma personal access token. Never logged or returned. */
  token: z.string().trim().min(10).max(200),
});

/** Whether the signed-in user has connected Figma. Never returns the token. */
export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    return Response.json(await getFigmaStatus(auth.id));
  } catch (error) {
    console.error("Failed to load Figma status", error);
    return apiError(500, "INTERNAL_ERROR", "The Figma connection could not be loaded.");
  }
}

/** Verifies a personal access token with Figma and stores it encrypted. */
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  if (!isSecretBoxConfigured()) {
    return apiError(503, "NOT_CONFIGURED", "The Figma integration is not configured on this server.");
  }

  const parsed = connectSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "INVALID_REQUEST", "Paste a Figma personal access token.");

  try {
    const { handle } = await connectFigma(auth.id, parsed.data.token);
    return Response.json({ available: true, connected: true, handle });
  } catch (error) {
    if (error instanceof FigmaError) {
      return apiError(error.code === "INVALID_TOKEN" ? 400 : 502, error.code, error.message);
    }
    console.error("Failed to connect Figma", error);
    return apiError(500, "INTERNAL_ERROR", "Figma could not be connected.");
  }
}

/** Removes the stored token. */
export async function DELETE(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    await disconnectFigma(auth.id);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Failed to disconnect Figma", error);
    return apiError(500, "INTERNAL_ERROR", "Figma could not be disconnected.");
  }
}
