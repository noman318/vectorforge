import "server-only";
import { RETENTION } from "@/lib/config/limits";
import { deleteConversion } from "@/server/conversions/conversion-records.service";
import { connectToDatabase } from "@/server/database/connection";
import { ConversionAssetModel } from "@/server/database/models/conversion-asset.model";
import { ConversionModel } from "@/server/database/models/conversion.model";
import { getStorage, type StorageArea } from "@/server/storage";
import { sweepStaleWorkspaces } from "@/server/storage/job-workspace";
import { ACTIVE_CONVERSION_STATUSES } from "@/types/conversion";

export interface CleanupReport {
  expiredConversions: number;
  orphanAssets: number;
  orphanFiles: number;
  staleWorkspaces: number;
  dryRun: boolean;
}

const STORAGE_AREAS: readonly StorageArea[] = ["uploads", "outputs"];

/**
 * Removes expired conversions and anything left behind by crashes:
 *
 *   1. Conversions past `expiresAt` (or, for records created before expiry
 *      was tracked, older than the retention period). Queued and running
 *      conversions are skipped and picked up on a later run.
 *   2. Asset records whose conversion no longer exists.
 *   3. Stored files with no asset record, older than a grace period so files
 *      from uploads still in progress are not touched.
 *   4. Job workspaces left by a crashed worker.
 *
 * Safe to run concurrently and repeatedly: every step is idempotent.
 */
export async function runCleanup(options: { dryRun?: boolean; now?: Date } = {}): Promise<CleanupReport> {
  const dryRun = options.dryRun ?? false;
  const now = options.now ?? new Date();
  await connectToDatabase();

  const report: CleanupReport = {
    expiredConversions: 0,
    orphanAssets: 0,
    orphanFiles: 0,
    staleWorkspaces: 0,
    dryRun,
  };

  // 1. Expired conversions.
  const expired = await ConversionModel.find(
    {
      status: { $nin: ACTIVE_CONVERSION_STATUSES },
      $or: [
        { expiresAt: { $lte: now } },
        {
          expiresAt: { $exists: false },
          createdAt: { $lte: new Date(now.getTime() - RETENTION.conversionTtlMs) },
        },
      ],
    },
    { _id: 1 },
  ).lean();
  for (const { _id } of expired) {
    if (dryRun) {
      report.expiredConversions++;
    } else if ((await deleteConversion(_id.toString(), null)) === "deleted") {
      report.expiredConversions++;
    }
  }

  // 2. Asset records without a conversion. Assets are read before
  // conversions, and only those past the grace period can be orphans, so an
  // upload finishing mid-run is never mistaken for one.
  const graceCutoff = now.getTime() - RETENTION.orphanFileGraceMs;
  const assets = await ConversionAssetModel.find(
    {},
    { conversionId: 1, storageKey: 1, createdAt: 1 },
  ).lean();
  const conversionIds = new Set(
    (await ConversionModel.find({}, { _id: 1 }).lean()).map(({ _id }) => _id.toString()),
  );
  const storage = getStorage();
  const knownKeys = new Set<string>();
  for (const asset of assets) {
    if (
      conversionIds.has(asset.conversionId.toString()) ||
      asset.createdAt.getTime() > graceCutoff
    ) {
      knownKeys.add(asset.storageKey);
      continue;
    }
    report.orphanAssets++;
    if (!dryRun) {
      await storage.delete(asset.storageKey);
      await ConversionAssetModel.deleteOne({ _id: asset._id });
    }
  }

  // 3. Files without an asset record.
  for (const area of STORAGE_AREAS) {
    for (const file of await storage.list(area)) {
      if (knownKeys.has(file.key) || file.modifiedAt.getTime() > graceCutoff) continue;
      report.orphanFiles++;
      if (!dryRun) await storage.delete(file.key);
    }
  }

  // 4. Workspaces from crashed jobs.
  if (!dryRun) {
    report.staleWorkspaces = await sweepStaleWorkspaces(RETENTION.orphanFileGraceMs);
  }

  return report;
}
