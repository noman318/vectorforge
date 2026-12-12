"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { deleteConversion } from "@/server/conversions/conversion-records.service";

export type DeleteConversionState = { ok: true } | { ok: false; message: string };

const conversionIdSchema = z.string().regex(/^[0-9a-f]{24}$/i);

/**
 * Deletes a conversion and its files from History. Server Actions are
 * public endpoints, so the ID is validated here as untrusted input.
 */
export async function deleteConversionAction(id: unknown): Promise<DeleteConversionState> {
  const parsed = conversionIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: "Invalid conversion." };

  try {
    const result = await deleteConversion(parsed.data);
    if (result === "not_deletable") {
      return { ok: false, message: "Cancel the conversion before deleting it." };
    }
    // "not_found" means it is already gone, which is what the user wanted.
    refresh();
    return { ok: true };
  } catch (error) {
    console.error("Failed to delete conversion", error);
    return { ok: false, message: "The conversion could not be deleted." };
  }
}
