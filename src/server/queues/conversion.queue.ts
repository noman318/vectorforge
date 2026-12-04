import "server-only";
import { Queue, type ConnectionOptions } from "bullmq";
import { JOB_LIMITS } from "@/lib/config/limits";
import { getServerEnv } from "@/server/config/env";

export const CONVERSION_QUEUE_NAME = "conversions";

export interface ConversionJobData {
  conversionId: string;
}

export function getRedisConnection(): ConnectionOptions {
  return {
    url: getServerEnv().REDIS_URL,
    // Required by BullMQ for blocking commands used by workers.
    maxRetriesPerRequest: null,
  };
}

// Cached on globalThis so dev-server hot reloads reuse one Redis connection.
const globalForQueue = globalThis as typeof globalThis & {
  __vfConversionQueue?: Queue<ConversionJobData>;
};

export function getConversionQueue(): Queue<ConversionJobData> {
  globalForQueue.__vfConversionQueue ??= new Queue<ConversionJobData>(
    CONVERSION_QUEUE_NAME,
    {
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
    },
  );
  return globalForQueue.__vfConversionQueue;
}

export async function enqueueConversionJob(jobId: string, data: ConversionJobData) {
  await getConversionQueue().add("convert", data, { jobId });
}

/**
 * Removes a job that has not started yet. Returns false if the job is
 * already running (locked by a worker) or gone; the worker then notices the
 * cancellation through the database instead.
 */
export async function removeWaitingJob(jobId: string): Promise<boolean> {
  const job = await getConversionQueue().getJob(jobId);
  if (!job) return false;
  try {
    await job.remove();
    return true;
  } catch {
    return false;
  }
}
