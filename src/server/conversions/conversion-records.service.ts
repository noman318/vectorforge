import "server-only";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { toConversionDto } from "@/server/conversions/conversion.dto";
import { connectToDatabase } from "@/server/database/connection";
import { ConversionAssetModel } from "@/server/database/models/conversion-asset.model";
import {
  ConversionModel,
  type ConversionDocument,
} from "@/server/database/models/conversion.model";
import {
  enqueueConversionJob,
  queueForFormat,
  removeWaitingJob,
} from "@/server/queues/conversion.queue";
import { getStorage } from "@/server/storage";
import {
  ACTIVE_CONVERSION_STATUSES,
  isDocumentFormat,
  type ConversionDto,
  type ConversionOptions,
  type ConversionStatus,
} from "@/types/conversion";

/** Statuses from which a conversion may be (re)queued. */
const STARTABLE_STATUSES: readonly ConversionStatus[] = ["UPLOADED", "FAILED", "CANCELLED"];

/** Statuses in which no job is running, so files can be removed safely. */
const DELETABLE_STATUSES: readonly ConversionStatus[] = [
  "UPLOADED",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
];

export async function getConversion(id: string): Promise<ConversionDto | null> {
  if (!mongoose.isValidObjectId(id)) return null;

  await connectToDatabase();
  const doc = await ConversionModel.findById(id).lean<ConversionDocument>();
  return doc ? toConversionDto(doc) : null;
}

export type StartConversionResult =
  | { ok: true; conversion: ConversionDto }
  | {
      ok: false;
      reason: "not_found" | "not_startable" | "options_required" | "queue_unavailable";
    };

/**
 * Queues a conversion. Raster images need conversion options; vector and
 * document imports take none (`options` is ignored for them).
 *
 * The status change and the new job ID are written atomically before the
 * job is enqueued, so a worker can never pick up a job whose record does not
 * yet say QUEUED. If Redis rejects the job, the record is marked FAILED.
 */
export async function startConversion(
  id: string,
  options: ConversionOptions | null,
): Promise<StartConversionResult> {
  if (!mongoose.isValidObjectId(id)) return { ok: false, reason: "not_found" };

  await connectToDatabase();
  const existing = await ConversionModel.findById(id, { originalFile: 1 }).lean<ConversionDocument>();
  if (!existing) return { ok: false, reason: "not_found" };

  const format = existing.originalFile.format;
  const isDocument = isDocumentFormat(format);
  if (!isDocument && !options) return { ok: false, reason: "options_required" };

  const jobId = randomUUID();
  const queued = await ConversionModel.findOneAndUpdate(
    { _id: id, status: { $in: STARTABLE_STATUSES } },
    {
      $set: {
        status: "QUEUED",
        jobId,
        queuedAt: new Date(),
        ...(isDocument ? {} : { options }),
      },
      // Clear results from any previous run.
      $unset: {
        engine: 1,
        error: 1,
        output: 1,
        processingTimeMs: 1,
        startedAt: 1,
        completedAt: 1,
        warnings: 1,
      },
    },
    { returnDocument: "after" },
  ).lean<ConversionDocument>();

  if (!queued) {
    const exists = await ConversionModel.exists({ _id: id });
    return { ok: false, reason: exists ? "not_startable" : "not_found" };
  }

  try {
    await enqueueConversionJob(queueForFormat(format), jobId, { conversionId: id });
  } catch (error) {
    console.error("Failed to enqueue conversion", error);
    await ConversionModel.updateOne(
      { _id: id, jobId, status: "QUEUED" },
      {
        $set: {
          status: "FAILED",
          completedAt: new Date(),
          error: {
            code: "QUEUE_UNAVAILABLE",
            message: "The conversion queue is unavailable. Try again shortly.",
          },
        },
      },
    );
    return { ok: false, reason: "queue_unavailable" };
  }

  return { ok: true, conversion: toConversionDto(queued) };
}

export type CancelConversionResult =
  | { ok: true; conversion: ConversionDto }
  | { ok: false; reason: "not_found" | "not_cancellable" };

/**
 * Cancels a queued or running conversion.
 *
 * The database is the source of truth: the record is set to CANCELLED
 * first. A waiting job is then removed from the queue; a running job is
 * stopped by the worker, which polls for cancellation and discards its
 * output.
 */
export async function cancelConversion(id: string): Promise<CancelConversionResult> {
  if (!mongoose.isValidObjectId(id)) return { ok: false, reason: "not_found" };

  await connectToDatabase();
  const cancelled = await ConversionModel.findOneAndUpdate(
    { _id: id, status: { $in: ACTIVE_CONVERSION_STATUSES } },
    { $set: { status: "CANCELLED", completedAt: new Date() } },
    { returnDocument: "after" },
  ).lean<ConversionDocument>();

  if (!cancelled) {
    const exists = await ConversionModel.exists({ _id: id });
    return { ok: false, reason: exists ? "not_cancellable" : "not_found" };
  }

  if (cancelled.jobId) {
    await removeWaitingJob(queueForFormat(cancelled.originalFile.format), cancelled.jobId).catch((error: unknown) => {
      console.error("Failed to remove cancelled job from queue", error);
    });
  }

  return { ok: true, conversion: toConversionDto(cancelled) };
}

export type DeleteConversionResult = "deleted" | "not_found" | "not_deletable";

/**
 * Deletes a conversion and all of its stored files. Refused while a job is
 * queued or running; cancel it first.
 */
export async function deleteConversion(id: string): Promise<DeleteConversionResult> {
  if (!mongoose.isValidObjectId(id)) return "not_found";

  await connectToDatabase();

  // Atomic status check, so a job queued concurrently cannot lose its input.
  const deleted = await ConversionModel.findOneAndDelete({
    _id: id,
    status: { $in: DELETABLE_STATUSES },
  }).lean();

  if (!deleted) {
    const exists = await ConversionModel.exists({ _id: id });
    return exists ? "not_deletable" : "not_found";
  }

  const assets = await ConversionAssetModel.find({ conversionId: id }).lean();
  const storage = getStorage();
  await Promise.all(assets.map((asset) => storage.delete(asset.storageKey)));
  await ConversionAssetModel.deleteMany({ conversionId: id });

  return "deleted";
}

/** Loads the stored SVG of a completed conversion. */
export async function getConversionResult(
  id: string,
): Promise<
  | { ok: true; svg: Buffer; filename: string }
  | { ok: false; reason: "not_found" | "not_ready" }
> {
  if (!mongoose.isValidObjectId(id)) return { ok: false, reason: "not_found" };

  await connectToDatabase();
  const conversion = await ConversionModel.findById(id).lean<ConversionDocument>();
  if (!conversion) return { ok: false, reason: "not_found" };
  if (conversion.status !== "COMPLETED" || !conversion.output) {
    return { ok: false, reason: "not_ready" };
  }

  const asset = await ConversionAssetModel.findOne({ conversionId: id, kind: "output" }).lean();
  if (!asset) return { ok: false, reason: "not_found" };

  return {
    ok: true,
    svg: await getStorage().get(asset.storageKey),
    filename: conversion.output.filename,
  };
}

/** Loads the original uploaded image of a conversion. */
export async function getConversionOriginal(
  id: string,
): Promise<{ ok: true; data: Buffer; mimeType: string } | { ok: false }> {
  if (!mongoose.isValidObjectId(id)) return { ok: false };

  await connectToDatabase();
  const asset = await ConversionAssetModel.findOne({ conversionId: id, kind: "original" }).lean();
  if (!asset) return { ok: false };

  return { ok: true, data: await getStorage().get(asset.storageKey), mimeType: asset.mimeType };
}

export const HISTORY_PAGE_SIZE = 20;

export interface ConversionPage {
  conversions: ConversionDto[];
  page: number;
  pageCount: number;
  total: number;
}

/** Newest-first page of conversions, optionally filtered by status. */
export async function listConversions(input: {
  page: number;
  status?: ConversionStatus;
}): Promise<ConversionPage> {
  await connectToDatabase();
  const filter = input.status ? { status: input.status } : {};
  const total = await ConversionModel.countDocuments(filter);
  const pageCount = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
  const page = Math.min(Math.max(1, input.page), pageCount);

  const docs = await ConversionModel.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * HISTORY_PAGE_SIZE)
    .limit(HISTORY_PAGE_SIZE)
    .lean<ConversionDocument[]>();

  return { conversions: docs.map(toConversionDto), page, pageCount, total };
}
