"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth/session";
import { deleteConversion } from "@/server/conversions/conversion-records.service";

export type DeleteConversionState = { ok: true } | { ok: false; message: string };

const conversionIdSchema = z.string().regex(/^[0-9a-f]{24}$/i);

/**
 * Deletes a conversion and its files from History. Server Actions are
 * public endpoints, so the session is verified and the ID validated here as
 * untrusted input; only the caller's own conversions can be deleted.
 */
export async function deleteConversionAction(id: unknown): Promise<DeleteConversionState> {
  const parsed = conversionIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: "Invalid conversion." };

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Your session has ended. Sign in again." };

  try {
    const result = await deleteConversion(parsed.data, user.id);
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
