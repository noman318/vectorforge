import "server-only";
import { Queue, type ConnectionOptions } from "bullmq";
import { JOB_LIMITS } from "@/lib/config/limits";
import { getServerEnv } from "@/server/config/env";
import type { InputFormat } from "@/types/conversion";

/**
 * Queues are split by the tools a job needs:
 *
 *   conversions  raster tracing and SVG import (Node-only; every worker)
 *   documents    PDF, EPS and AI import (needs Inkscape; only workers that
 *                found Inkscape at startup listen here)
 *
 * so a worker never picks up a job it cannot run.
 */
export const CONVERSION_QUEUE_NAME = "conversions";
export const DOCUMENT_QUEUE_NAME = "documents";

export type QueueName = typeof CONVERSION_QUEUE_NAME | typeof DOCUMENT_QUEUE_NAME;

export interface ConversionJobData {
  conversionId: string;
}

export function queueForFormat(format: InputFormat): QueueName {
  return format === "pdf" || format === "eps" || format === "ai"
    ? DOCUMENT_QUEUE_NAME
    : CONVERSION_QUEUE_NAME;
}

export function getRedisConnection(): ConnectionOptions {
  return {
    url: getServerEnv().REDIS_URL,
    // Required by BullMQ for blocking commands used by workers.
    maxRetriesPerRequest: null,
  };
}

// Cached on globalThis so dev-server hot reloads reuse Redis connections.
const globalForQueue = globalThis as typeof globalThis & {
  __vfQueues?: Map<QueueName, Queue<ConversionJobData>>;
};

export function getQueue(name: QueueName): Queue<ConversionJobData> {
  const queues = (globalForQueue.__vfQueues ??= new Map());
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue<ConversionJobData>(name, {
      connection: {
        ...getRedisConnection(),
        // HTTP requests should fail fast when Redis is down, not hang.
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      },
      defaultJobOptions: {
        attempts: JOB_LIMITS.maxAttempts,
        backoff: { type: "exponential", delay: JOB_LIMITS.retryBackoffMs },
        // Job state lives in MongoDB; keep Redis small.
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
    queues.set(name, queue);
  }
  return queue;
}

export async function enqueueConversionJob(
  queue: QueueName,
  jobId: string,
  data: ConversionJobData,
) {
  await getQueue(queue).add("convert", data, { jobId });
}

/**
 * Removes a job that has not started yet. Returns false if the job is
 * already running (locked by a worker) or gone; the worker then notices the
 * cancellation through the database instead.
 */
export async function removeWaitingJob(queue: QueueName, jobId: string): Promise<boolean> {
  const job = await getQueue(queue).getJob(jobId);
  if (!job) return false;
  try {
    await job.remove();
    return true;
  } catch {
    return false;
  }
}
