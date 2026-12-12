import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { UnrecoverableError, type Job } from "bullmq";
import { JOB_LIMITS } from "@/lib/config/limits";
import { ConversionFailure } from "@/server/conversion/conversion-failure";
import { runConversionPipeline } from "@/server/conversion/conversion.service";
import { connectToDatabase } from "@/server/database/connection";
import { ConversionAssetModel } from "@/server/database/models/conversion-asset.model";
import {
  ConversionModel,
  type ConversionDocument,
} from "@/server/database/models/conversion.model";
import type { ConversionJobData } from "@/server/queues/conversion.queue";
import { createStorageKey, getStorage } from "@/server/storage";
import { createJobWorkspace, removeJobWorkspace } from "@/server/storage/job-workspace";
import {
  ACTIVE_CONVERSION_STATUSES,
  type ConversionError,
  isDocumentFormat,
  type ConversionOptions,
  type InputFormat,
} from "@/types/conversion";

/** Raster format of a stored original, keyed by its asset MIME type. */
const STORED_RASTER_FORMATS: Record<string, InputFormat> = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/webp": "webp",
  "image/bmp": "bmp",
};

/**
 * Format of the stored file. Documents are stored as uploaded; raster
 * uploads are re-encoded, so their stored format can differ (BMP → PNG).
 */
function storedFormat(uploaded: InputFormat, mimeType: string): InputFormat {
  if (isDocumentFormat(uploaded)) return uploaded;
  return STORED_RASTER_FORMATS[mimeType] ?? uploaded;
}

/** Abort reason used when the user cancels; distinguishes it from a timeout. */
class JobCancelled extends Error {
  constructor() {
    super("Conversion was cancelled.");
    this.name = "JobCancelled";
  }
}

/**
 * Filter matching the record only while this job still owns it: same run
 * (job ID) and still active. Every write from the worker uses it, so a
 * cancelled, deleted or re-queued conversion is never overwritten.
 */
function ownedBy(conversionId: string, jobId: string) {
  return {
    _id: conversionId,
    jobId,
    status: { $in: ACTIVE_CONVERSION_STATUSES },
  };
}

function rejectOnAbort(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

function toConversionError(error: unknown): ConversionError {
  if (error instanceof ConversionFailure) {
    return { code: error.code, message: error.message };
  }
  return { code: "WORKER_FAILURE", message: "The conversion failed unexpectedly." };
}

/** Marks a conversion FAILED if this job still owns it. Safe to call twice. */
export async function markJobFailed(
  conversionId: string,
  jobId: string,
  error: ConversionError,
): Promise<void> {
  await connectToDatabase();
  await ConversionModel.updateOne(ownedBy(conversionId, jobId), {
    $set: { status: "FAILED", error, completedAt: new Date() },
  });
}

async function storeOutput(
  conversion: ConversionDocument,
  jobId: string,
  outputPath: string,
  details: {
    engineId: string;
    width: number;
    height: number;
    processingTimeMs: number;
    warnings: string[];
  },
): Promise<void> {
  const svg = await readFile(outputPath);
  const storage = getStorage();
  const storageKey = createStorageKey("outputs", "svg");
  await storage.put(storageKey, svg);

  const baseName = path.parse(conversion.originalFile.filename).name || "vectorforge";
  const completed = await ConversionModel.findOneAndUpdate(
    ownedBy(conversion._id.toString(), jobId),
    {
      $set: {
        status: "COMPLETED",
        engine: details.engineId,
        processingTimeMs: details.processingTimeMs,
        completedAt: new Date(),
        ...(details.warnings.length > 0 ? { warnings: details.warnings } : {}),
        output: {
          filename: `${baseName}.svg`,
          format: "svg",
          size: svg.length,
          width: details.width,
          height: details.height,
        },
      },
    },
  );

  if (!completed) {
    // Cancelled or deleted while finishing; discard the output.
    await storage.delete(storageKey);
    return;
  }

  await ConversionAssetModel.create({
    conversionId: conversion._id,
    kind: "output",
    storageKey,
    mimeType: "image/svg+xml",
    size: svg.length,
    width: details.width,
    height: details.height,
  });
}

/**
 * BullMQ processor for one conversion job.
 *
 * Failure handling:
 *   - ConversionFailure (non-retryable), timeout, last attempt → FAILED and
 *     UnrecoverableError, so BullMQ does not retry.
 *   - Other errors with attempts left → back to QUEUED and rethrown, so
 *     BullMQ retries with backoff.
 *   - Cancellation → returns quietly; the record is already CANCELLED.
 */
export async function processConversionJob(job: Job<ConversionJobData>): Promise<void> {
  const { conversionId } = job.data;
  const jobId = job.id;
  if (!jobId) throw new UnrecoverableError("Job has no ID.");

  await connectToDatabase();

  const startedAt = Date.now();
  const conversion = await ConversionModel.findOneAndUpdate(
    ownedBy(conversionId, jobId),
    { $set: { status: "PROCESSING", startedAt: new Date(startedAt) } },
    { returnDocument: "after" },
  ).lean<ConversionDocument>();

  // Cancelled, deleted or superseded by a newer run: nothing to do.
  if (!conversion) return;

  const controller = new AbortController();
  const { signal } = controller;

  const timeout = setTimeout(() => {
    controller.abort(
      new ConversionFailure(
        "PROCESSING_TIMEOUT",
        `The conversion did not finish within ${JOB_LIMITS.processingTimeoutMs / 1000} seconds.`,
      ),
    );
  }, JOB_LIMITS.processingTimeoutMs);

  const cancellationPoll = setInterval(() => {
    ConversionModel.exists(ownedBy(conversionId, jobId))
      .then((owned) => {
        if (!owned) controller.abort(new JobCancelled());
      })
      .catch(() => undefined); // transient DB errors: check again next tick
  }, JOB_LIMITS.cancellationPollMs);

  let workspaceDir: string | undefined;
  try {
    const original = await ConversionAssetModel.findOne({
      conversionId,
      kind: "original",
    }).lean();
    if (!original) {
      throw new ConversionFailure("INPUT_MISSING", "The uploaded file could not be found.");
    }

    workspaceDir = await createJobWorkspace();
    const inputPath = path.join(
      workspaceDir,
      `input${path.extname(original.storageKey)}`,
    );
    await writeFile(inputPath, await getStorage().get(original.storageKey));

    const { engineId, result, warnings } = await Promise.race([
      runConversionPipeline({
        inputPath,
        inputFormat: storedFormat(conversion.originalFile.format as InputFormat, original.mimeType),
        options: (conversion.options as ConversionOptions | undefined) ?? null,
        workspaceDir,
        signal,
        onOptimizing: async () => {
          await ConversionModel.updateOne(ownedBy(conversionId, jobId), {
            $set: { status: "OPTIMIZING" },
          });
        },
      }),
      // Stops waiting even if an engine ignores the abort signal.
      rejectOnAbort(signal),
    ]);

    signal.throwIfAborted();
    await storeOutput(conversion, jobId, result.outputPath, {
      engineId,
      width: result.width,
      height: result.height,
      processingTimeMs: Date.now() - startedAt,
      warnings,
    });
  } catch (error) {
    const reason: unknown = signal.aborted ? signal.reason : error;

    if (reason instanceof JobCancelled) return;

    const isFinalAttempt = job.attemptsStarted >= (job.opts.attempts ?? 1);
    const retryable = !(reason instanceof ConversionFailure) || reason.retryable;

    if (!retryable || isFinalAttempt) {
      await markJobFailed(conversionId, jobId, toConversionError(reason));
      throw new UnrecoverableError(reason instanceof Error ? reason.message : String(reason));
    }

    await ConversionModel.updateOne(ownedBy(conversionId, jobId), {
      $set: { status: "QUEUED" },
    });
    throw reason;
  } finally {
    clearTimeout(timeout);
    clearInterval(cancellationPoll);
    if (workspaceDir) {
      await removeJobWorkspace(workspaceDir).catch((error: unknown) => {
        console.error("Failed to remove job workspace", error);
      });
    }
  }
}
