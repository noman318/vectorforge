/**
 * Conversion worker entry point.
 *
 *   npm run worker
 *
 * Runs outside Next.js as a plain Node process. All business logic lives in
 * `src/server/`; this file only wires the queue to the processor and handles
 * process lifecycle.
 */
import { UnrecoverableError, Worker } from "bullmq";
import mongoose from "mongoose";
import { JOB_LIMITS } from "@/lib/config/limits";
import { markJobFailed, processConversionJob } from "@/server/conversion/conversion.processor";
import {
  CONVERSION_QUEUE_NAME,
  getRedisConnection,
  type ConversionJobData,
} from "@/server/queues/conversion.queue";
import { runCleanup } from "@/server/maintenance/cleanup.service";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

const worker = new Worker<ConversionJobData>(CONVERSION_QUEUE_NAME, processConversionJob, {
  connection: getRedisConnection(),
  concurrency: JOB_LIMITS.workerConcurrency,
  // A job whose worker died is retried once, then failed.
  maxStalledCount: 1,
});

worker.on("ready", () => {
  console.log(
    `[worker] listening on "${CONVERSION_QUEUE_NAME}" with concurrency ${JOB_LIMITS.workerConcurrency}`,
  );
});

worker.on("active", (job) => {
  console.log(`[worker] job ${job.id} started (conversion ${job.data.conversionId})`);
});

worker.on("completed", (job) => {
  console.log(`[worker] job ${job.id} finished`);
});

worker.on("failed", (job, error) => {
  if (!job?.id) {
    console.error("[worker] job failed without an ID", error);
    return;
  }
  const final =
    error instanceof UnrecoverableError || job.attemptsMade >= (job.opts.attempts ?? 1);
  console.error(`[worker] job ${job.id} failed${final ? "" : ", will retry"}: ${error.message}`);

  // The processor already records failures it sees. This covers jobs that
  // never reached it, e.g. a job that stalled because its worker crashed.
  if (final) {
    void markJobFailed(job.data.conversionId, job.id, {
      code: "WORKER_FAILURE",
      message: "The conversion stopped unexpectedly.",
    }).catch((dbError: unknown) => console.error("[worker] could not record failure", dbError));
  }
});

worker.on("error", (error) => {
  console.error("[worker] error", error);
});

// Hourly retention cleanup: expired conversions, orphaned files and
// workspaces left by crashed jobs. Idempotent, so several workers may run it.
async function cleanup() {
  try {
    const report = await runCleanup();
    const removed =
      report.expiredConversions + report.orphanAssets + report.orphanFiles + report.staleWorkspaces;
    if (removed > 0) console.log("[worker] cleanup", report);
  } catch (error) {
    console.error("[worker] cleanup failed", error);
  }
}
void cleanup();
const cleanupTimer = setInterval(cleanup, CLEANUP_INTERVAL_MS);

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] ${signal} received, finishing active jobs…`);
  clearInterval(cleanupTimer);
  await worker.close();
  await mongoose.disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
