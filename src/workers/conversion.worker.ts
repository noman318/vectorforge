/**
 * Conversion worker entry point.
 *
 *   npm run worker                          on the host (raster + SVG)
 *   docker compose --profile worker up -d   in a container with Inkscape
 *                                           (adds PDF, EPS and AI)
 *
 * Runs outside Next.js as a plain Node process. All business logic lives in
 * `src/server/`; this file only wires queues to the processor and handles
 * process lifecycle.
 */
import { UnrecoverableError, Worker } from "bullmq";
import mongoose from "mongoose";
import { JOB_LIMITS } from "@/lib/config/limits";
import { markJobFailed, processConversionJob } from "@/server/conversion/conversion.processor";
import { detectInkscape } from "@/server/conversion/engines/documents/inkscape.engine";
import { runCleanup } from "@/server/maintenance/cleanup.service";
import {
  CONVERSION_QUEUE_NAME,
  DOCUMENT_QUEUE_NAME,
  getRedisConnection,
  type ConversionJobData,
  type QueueName,
} from "@/server/queues/conversion.queue";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

let shuttingDown = false;

function startWorker(queue: QueueName): Worker<ConversionJobData> {
  const worker = new Worker<ConversionJobData>(queue, processConversionJob, {
    connection: getRedisConnection(),
    concurrency: JOB_LIMITS.workerConcurrency,
    // A job whose worker died is retried once, then failed.
    maxStalledCount: 1,
  });
  const tag = `[worker:${queue}]`;

  worker.on("ready", () => {
    console.log(`${tag} listening with concurrency ${JOB_LIMITS.workerConcurrency}`);
  });
  worker.on("active", (job) => {
    console.log(`${tag} job ${job.id} started (conversion ${job.data.conversionId})`);
  });
  worker.on("completed", (job) => {
    console.log(`${tag} job ${job.id} finished`);
  });
  worker.on("failed", (job, error) => {
    if (!job?.id) {
      console.error(`${tag} job failed without an ID`, error);
      return;
    }
    const final =
      error instanceof UnrecoverableError || job.attemptsMade >= (job.opts.attempts ?? 1);
    console.error(`${tag} job ${job.id} failed${final ? "" : ", will retry"}: ${error.message}`);

    // The processor already records failures it sees. This covers jobs that
    // never reached it, e.g. a job that stalled because its worker crashed.
    if (final) {
      void markJobFailed(job.data.conversionId, job.id, {
        code: "WORKER_FAILURE",
        message: "The conversion stopped unexpectedly.",
      }).catch((dbError: unknown) => console.error(`${tag} could not record failure`, dbError));
    }
  });
  worker.on("error", (error) => {
    console.error(`${tag} error`, error);
  });
  return worker;
}

const workers: Worker<ConversionJobData>[] = [startWorker(CONVERSION_QUEUE_NAME)];

// Serve PDF/EPS/AI imports only where Inkscape can actually run; elsewhere
// those jobs wait in their queue for a capable worker instead of failing.
void detectInkscape().then((version) => {
  if (shuttingDown) return;
  if (version) {
    console.log(`[worker] ${version} found; serving document imports`);
    workers.push(startWorker(DOCUMENT_QUEUE_NAME));
  } else {
    console.log("[worker] Inkscape not found; PDF, EPS and AI imports are left to other workers");
  }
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

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] ${signal} received, finishing active jobs…`);
  clearInterval(cleanupTimer);
  await Promise.all(workers.map((worker) => worker.close()));
  await mongoose.disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
