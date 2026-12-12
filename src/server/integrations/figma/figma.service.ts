import "server-only";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { connectToDatabase } from "@/server/database/connection";
import { FigmaConnectionModel } from "@/server/database/models/figma-connection.model";
import {
  exportNodesAsSvg,
  FigmaError,
  getFigmaUser,
  parseFigmaLink,
  resolveImportNodes,
} from "@/server/integrations/figma/figma.client";
import { isSecretBoxConfigured, open, seal } from "@/server/security/secret-box";
import { createUpload } from "@/server/uploads/upload.service";
import type { ConversionDto } from "@/types/conversion";

export type FigmaStatus =
  | { available: false }
  | { available: true; connected: false }
  | { available: true; connected: true; handle: string };

export async function getFigmaStatus(userId: string): Promise<FigmaStatus> {
  if (!isSecretBoxConfigured()) return { available: false };
  await connectToDatabase();
  const connection = await FigmaConnectionModel.findOne({ userId }).lean();
  return connection
    ? { available: true, connected: true, handle: connection.figmaHandle }
    : { available: true, connected: false };
}

/** Verifies a personal access token with Figma and stores it encrypted. */
export async function connectFigma(userId: string, token: string): Promise<{ handle: string }> {
  const { handle } = await getFigmaUser(token);
  await connectToDatabase();
  await FigmaConnectionModel.updateOne(
    { userId },
    { $set: { userId, token: seal(token, userId), figmaHandle: handle } },
    { upsert: true },
  );
  return { handle };
}

export async function disconnectFigma(userId: string): Promise<void> {
  await connectToDatabase();
  await FigmaConnectionModel.deleteOne({ userId });
}

/** "Logo / primary" → "Logo - primary.svg" (Figma uses / for naming hierarchy). */
function safeFilename(name: string): string {
  const cleaned = name
    .replace(/\s*[\\/]\s*/g, " - ")
    .replace(/[:*?"<>|\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return `${cleaned || "Figma frame"}.svg`;
}

export interface FigmaImportResult {
  conversions: ConversionDto[];
  /** Frames Figma rendered but VectorForge rejected, with the reason. */
  failed: { name: string; message: string }[];
  /** True when the page had more frames than one import allows. */
  truncated: boolean;
}

/**
 * Imports frames from a Figma link. Each frame is rendered by Figma as SVG
 * and then goes through the same upload path as a user-uploaded SVG
 * (validation, sanitising, automatic import job).
 */
export async function importFromFigma(userId: string, link: string): Promise<FigmaImportResult> {
  const parsed = parseFigmaLink(link);
  await connectToDatabase();
  const connection = await FigmaConnectionModel.findOne({ userId }).lean();
  if (!connection) throw new FigmaError("INVALID_TOKEN", "Connect Figma in Settings first.");
  const token = open(connection.token, userId);

  const { nodes, truncated } = await resolveImportNodes(token, parsed, UPLOAD_LIMITS.maxBatchSize);
  if (nodes.length === 0) {
    throw new FigmaError("NOT_FOUND", "No frames were found on the first page of this file.");
  }
  const files = await exportNodesAsSvg(token, parsed.fileKey, nodes.map((node) => node.id));

  const result: FigmaImportResult = { conversions: [], failed: [], truncated };
  for (const node of nodes) {
    const data = files.get(node.id);
    if (!data) {
      result.failed.push({ name: node.name, message: "Figma could not render this frame." });
      continue;
    }
    const upload = await createUpload({ userId, filename: safeFilename(node.name), data });
    if (upload.ok) result.conversions.push(upload.conversion);
    else result.failed.push({ name: node.name, message: upload.message });
  }
  return result;
}
