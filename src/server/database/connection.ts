import "server-only";
import mongoose from "mongoose";
import { getServerEnv } from "@/server/config/env";

interface MongooseCache {
  promise: Promise<typeof mongoose> | null;
}

// Cached on globalThis so dev-server hot reloads reuse one connection instead
// of opening a new pool on every module re-evaluation.
const globalForMongoose = globalThis as typeof globalThis & {
  __vfMongoose?: MongooseCache;
};

const cache = (globalForMongoose.__vfMongoose ??= { promise: null });

export async function connectToDatabase(): Promise<typeof mongoose> {
  cache.promise ??= mongoose
    .connect(getServerEnv().MONGODB_URI, {
      // Fail fast instead of queueing operations while disconnected.
      bufferCommands: false,
      serverSelectionTimeoutMS: 5_000,
    })
    .catch((error: unknown) => {
      // Allow the next request to retry after a failed connection attempt.
      cache.promise = null;
      throw error;
    });

  return cache.promise;
}
