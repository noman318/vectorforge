import { requestConversion, type ApiResult } from "@/lib/api-client";
import type { ConversionDto, ConversionOptions } from "@/types/conversion";

const BASE = "/api/v1/conversions";

/** `options` is null for vector/document imports, which take none. */
export function startConversionRequest(
  conversionId: string,
  options: ConversionOptions | null,
): Promise<ApiResult<ConversionDto>> {
  return requestConversion(
    BASE,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options ? { conversionId, options } : { conversionId }),
    },
    "The conversion could not be started.",
  );
}

export function cancelConversionRequest(conversionId: string): Promise<ApiResult<ConversionDto>> {
  return requestConversion(
    `${BASE}/${encodeURIComponent(conversionId)}/cancel`,
    { method: "POST" },
    "The conversion could not be cancelled.",
  );
}

export function fetchConversion(conversionId: string): Promise<ApiResult<ConversionDto>> {
  return requestConversion(
    `${BASE}/${encodeURIComponent(conversionId)}`,
    { cache: "no-store" },
    "The conversion status could not be loaded.",
  );
}

export function conversionResultUrl(conversionId: string): string {
  return `${BASE}/${encodeURIComponent(conversionId)}/result`;
}
