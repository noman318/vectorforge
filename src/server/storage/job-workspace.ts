import "server-only";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { getServerEnv } from "@/server/config/env";

function workspacesRoot(): string {
  return path.resolve(getServerEnv().STORAGE_ROOT, "temp", "jobs");
}

/**
 * Creates a private scratch directory for one job. Engines receive file
 * paths, so they work on local copies here rather than on storage keys.
 */
export async function createJobWorkspace(): Promise<string> {
  const root = workspacesRoot();
  await mkdir(root, { recursive: true });
  return mkdtemp(path.join(root, "job-"));
}

export async function removeJobWorkspace(dir: string): Promise<void> {
  // Guard against deleting anything outside the workspaces root.
  if (!path.resolve(dir).startsWith(workspacesRoot() + path.sep)) {
    throw new Error(`Refusing to remove non-workspace path: ${dir}`);
  }
  await rm(dir, { recursive: true, force: true });
}

/**
 * Deletes workspaces left behind by a crashed worker. Only directories older
 * than `maxAgeMs` are removed, so jobs running in other worker processes are
 * not affected.
 */
export async function sweepStaleWorkspaces(maxAgeMs: number): Promise<number> {
  const root = workspacesRoot();
  let entries: string[];
  try {
    entries = await readdir(root);
  } catch {
    return 0;
  }

  const cutoff = Date.now() - maxAgeMs;
  let removed = 0;
  for (const name of entries) {
    if (!name.startsWith("job-")) continue;
    const dir = path.join(root, name);
    const info = await stat(dir).catch(() => null);
    if (info?.isDirectory() && info.mtimeMs < cutoff) {
      await rm(dir, { recursive: true, force: true });
      removed++;
    }
  }
  return removed;
}
