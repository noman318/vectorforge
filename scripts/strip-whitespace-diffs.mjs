#!/usr/bin/env node
/**
 * Discards whitespace-only changes from the git working tree.
 *
 * Default: files whose unstaged diff is whitespace-only are restored from the index.
 * --hunks:  additionally, in files that also contain real changes, whitespace-only
 *           lines are reverted while the real changes are kept.
 * --blank-lines: treat added/removed blank lines as whitespace too.
 * --dry-run: report what would change without touching anything.
 *
 * Only unstaged changes (working tree vs. index) are considered. Staged changes,
 * untracked files and binary files are left alone.
 *
 * Usage: node scripts/strip-whitespace-diffs.mjs [--dry-run] [--hunks] [--blank-lines] [-- <paths...>]
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
const flags = new Set(sep === -1 ? argv : argv.slice(0, sep));
const pathspecs = sep === -1 ? [] : argv.slice(sep + 1);

const dryRun = flags.has("--dry-run");
const hunks = flags.has("--hunks");
const blankLines = flags.has("--blank-lines");

const known = new Set(["--dry-run", "--hunks", "--blank-lines", "--help", "-h"]);
for (const f of flags) {
  if (!known.has(f)) {
    console.error(`Unknown option: ${f}`);
    process.exit(2);
  }
}
if (flags.has("--help") || flags.has("-h")) {
  console.log(
    "Usage: node scripts/strip-whitespace-diffs.mjs [--dry-run] [--hunks] [--blank-lines] [-- <paths...>]",
  );
  process.exit(0);
}

function git(args, input) {
  return execFileSync("git", args, {
    cwd: root,
    input,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

const wsFlags = ["--ignore-all-space", "--ignore-cr-at-eol"];
if (blankLines) wsFlags.push("--ignore-blank-lines");

const scope = ["--", ...pathspecs.map((p) => path.relative(root, path.resolve(p)) || ".")];

// Modified (not added/deleted/renamed) text files with unstaged changes.
const files = git(["diff", "--numstat", "--diff-filter=M", "-z", ...scope])
  .split("\0")
  .filter(Boolean)
  .map((line) => line.split("\t"))
  .filter(([added]) => added !== "-") // "-" = binary
  .map(([, , file]) => file);

const reverted = [];
const cleaned = [];
const failed = [];

for (const file of files) {
  const realDiff = git(["diff", "--no-color", "--no-ext-diff", "-U0", ...wsFlags, "--", file]);

  if (realDiff.trim() === "") {
    reverted.push(file);
    if (!dryRun) git(["checkout", "--", file]);
    continue;
  }

  if (!hunks) continue;

  // File has real changes: reset it to the index, then re-apply only the
  // non-whitespace hunks. Restore the original bytes if anything goes wrong.
  const abs = path.join(root, file);
  const original = readFileSync(abs);
  if (dryRun) {
    cleaned.push(file);
    continue;
  }
  const fullDiff = () => git(["diff", "--no-color", "--no-ext-diff", "--ignore-cr-at-eol", "--", file]);
  const before = fullDiff();
  try {
    git(["checkout", "--", file]);
    git(["apply", "--unidiff-zero", "--ignore-whitespace", "--whitespace=nowarn", "-"], realDiff);
    if (fullDiff() !== before) cleaned.push(file);
  } catch (err) {
    writeFileSync(abs, original);
    failed.push({ file, reason: String(err.stderr || err.message).trim() });
  }
}

const prefix = dryRun ? "[dry-run] would " : "";
for (const f of reverted) console.log(`${prefix}revert (whitespace only): ${f}`);
for (const f of cleaned) console.log(`${prefix}strip whitespace hunks:   ${f}`);
for (const { file, reason } of failed) console.error(`skipped (patch failed):    ${file}\n  ${reason}`);

console.log(
  `\n${files.length} modified file(s) checked; ${reverted.length} reverted` +
    (hunks ? `, ${cleaned.length} cleaned` : "") +
    (failed.length ? `, ${failed.length} failed` : "") +
    (dryRun ? " (dry run, nothing changed)" : ""),
);
process.exit(failed.length ? 1 : 0);
