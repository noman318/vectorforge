import type { ApiErrorBody, ConversionDto } from "@/types/conversion";

export interface ClientError {
  code: string;
  message: string;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ClientError };

export const NETWORK_ERROR: ClientError = {
  code: "NETWORK_ERROR",
  message: "The request could not reach the server. Check your connection and try again.",
};

/** Extracts the `{ error }` body returned by `/api/v1`, with a fallback. */
export function readApiError(body: unknown, fallback: string): ClientError {
  const error = (body as Partial<ApiErrorBody> | null)?.error;
  if (error && typeof error.code === "string" && typeof error.message === "string") {
    return error;
  }
  return { code: "INTERNAL_ERROR", message: fallback };
}

/**
 * Sends a request that responds with `{ conversion }` and returns it.
 * Never throws: network and HTTP errors become `{ ok: false }`.
 */
export async function requestConversion(
  url: string,
  init: RequestInit,
  fallbackMessage: string,
): Promise<ApiResult<ConversionDto>> {
  try {
    const response = await fetch(url, init);
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) {
      const conversion = (body as { conversion?: ConversionDto } | null)?.conversion;
      if (conversion) return { ok: true, data: conversion };
    }
    return { ok: false, error: readApiError(body, fallbackMessage) };
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
}
