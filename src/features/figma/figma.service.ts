import { NETWORK_ERROR, readApiError, type ApiResult } from "@/lib/api-client";
import type { ConversionDto } from "@/types/conversion";

const BASE = "/api/v1/integrations/figma";

export type FigmaStatus =
  | { available: false }
  | { available: true; connected: false }
  | { available: true; connected: true; handle: string };

export interface FigmaImportResult {
  conversions: ConversionDto[];
  failed: { name: string; message: string }[];
  truncated: boolean;
}

async function request<T>(url: string, init: RequestInit, fallback: string): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, { cache: "no-store", ...init });
    if (response.status === 204) return { ok: true, data: undefined as T };
    const body: unknown = await response.json().catch(() => null);
    return response.ok ? { ok: true, data: body as T } : { ok: false, error: readApiError(body, fallback) };
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const fetchFigmaStatus = () =>
  request<FigmaStatus>(BASE, {}, "The Figma connection could not be loaded.");

export const connectFigma = (token: string) =>
  request<FigmaStatus>(BASE, json({ token }), "Figma could not be connected.");

export const disconnectFigma = () =>
  request<void>(BASE, { method: "DELETE" }, "Figma could not be disconnected.");

export const importFromFigma = (url: string) =>
  request<FigmaImportResult>(`${BASE}/import`, json({ url }), "The Figma import failed.");
