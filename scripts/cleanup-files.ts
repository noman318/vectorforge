/**
 * Removes expired conversions and orphaned files.
 *
 *   npm run cleanup             delete
 *   npm run cleanup -- --dry-run  report only
 *
 * The worker also runs this hourly; the script is for cron jobs and manual
 * maintenance.
 */
import mongoose from "mongoose";
import { runCleanup } from "@/server/maintenance/cleanup.service";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const report = await runCleanup({ dryRun });
  const verb = dryRun ? "Would remove" : "Removed";
  console.log(
    `${verb}: ${report.expiredConversions} expired conversion(s), ` +
      `${report.orphanAssets} orphaned asset record(s), ${report.orphanFiles} orphaned file(s)` +
      (dryRun ? "" : `, ${report.staleWorkspaces} stale job workspace(s)`),
  );
}

main()
  .catch((error: unknown) => {
    console.error("Cleanup failed:", error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
