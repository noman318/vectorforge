import "server-only";
import type { ApiErrorBody } from "@/types/conversion";

export function apiError(status: number, code: string, message: string): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status });
}
