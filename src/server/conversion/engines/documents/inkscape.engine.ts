import "server-only";
import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { getServerEnv } from "@/server/config/env";
import { ConversionFailure } from "@/server/conversion/conversion-failure";
import type { ConversionEngine } from "@/server/conversion/engines/interfaces/conversion-engine";

const STDERR_LIMIT = 4_000;

function probe(command: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(command, args, { timeout: 30_000, windowsHide: true }, (error, stdout) =>
      resolve(error ? null : stdout.trim().split("\n")[0] || command),
    );
  });
}

/**
 * Returns the installed Inkscape version, or null if it cannot be run.
 * Workers call this at startup to decide whether to serve the documents
 * queue. Ghostscript is reported too because EPS import needs it.
 */
export async function detectInkscape(): Promise<string | null> {
  const env = getServerEnv();
  const inkscape = await probe(env.INKSCAPE_PATH, ["--version"]);
  if (!inkscape) return null;
  const ghostscript = await probe(env.GHOSTSCRIPT_PATH, ["--version"]);
  return ghostscript ? `${inkscape}, Ghostscript ${ghostscript}` : `${inkscape} (no Ghostscript: EPS import unavailable)`;
}

/**
 * Runs an external tool in the job workspace. Killed on cancellation or
 * timeout; a non-zero exit becomes `failure`.
 */
function runTool(
  command: string,
  args: string[],
  workspaceDir: string,
  signal: AbortSignal,
  failure: ConversionFailure,
): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: workspaceDir,
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
      // Keep preferences and caches inside the job workspace, so jobs cannot
      // affect each other and nothing is left behind.
      env: {
        ...process.env,
        HOME: workspaceDir,
        XDG_CONFIG_HOME: workspaceDir,
        XDG_CACHE_HOME: workspaceDir,
      },
    });

    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_LIMIT);
    });

    const onAbort = () => {
      child.kill("SIGKILL");
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });

    child.on("error", (error: NodeJS.ErrnoException) => {
      signal.removeEventListener("abort", onAbort);
      reject(
        error.code === "ENOENT"
          ? new ConversionFailure("ENGINE_UNAVAILABLE", `${path.basename(command)} is not installed on the worker.`)
          : error,
      );
    });

    child.on("exit", (code, exitSignal) => {
      signal.removeEventListener("abort", onAbort);
      if (signal.aborted) return;
      if (code === 0) {
        resolve();
        return;
      }
      console.error(`[${path.basename(command)}] exited with ${code ?? exitSignal}: ${stderr}`);
      reject(failure);
    });
  });
}

/**
 * PDF, EPS and PDF-compatible AI import through the Inkscape CLI, an
 * external executable installed in the worker image (not an npm package).
 *
 * EPS is first converted to PDF with Ghostscript in SAFER mode: Inkscape's
 * own EPS importer opens a dialog and crashes without a display, and running
 * Ghostscript directly keeps its sandboxing flags under our control.
 *
 * Only the first page is imported, and text is converted to paths so the
 * result does not depend on fonts installed where it is viewed.
 */
export const inkscapeEngine: ConversionEngine = {
  id: "inkscape",

  supports(inputFormat) {
    return inputFormat === "pdf" || inputFormat === "eps" || inputFormat === "ai";
  },

  async convert(input, _options, context) {
    if (input.kind !== "document") throw new Error("Inkscape only imports documents.");
    const { signal, workspaceDir } = context;
    const env = getServerEnv();

    let source = input.path;
    if (input.format === "eps") {
      source = path.join(workspaceDir, "converted.pdf");
      await runTool(
        env.GHOSTSCRIPT_PATH,
        [
          "-dSAFER",
          "-dBATCH",
          "-dNOPAUSE",
          "-dQUIET",
          "-dEPSCrop",
          "-sDEVICE=pdfwrite",
          `-sOutputFile=${source}`,
          input.path,
        ],
        workspaceDir,
        signal,
        new ConversionFailure("ENGINE_FAILED", "This EPS file could not be read."),
      );
    }

    const svgPath = path.join(workspaceDir, "imported.svg");
    await runTool(
      env.INKSCAPE_PATH,
      [
        source,
        "--export-type=svg",
        "--export-plain-svg",
        "--export-text-to-path",
        // --pdf-page works on Inkscape 1.0 through 1.4 (Debian ships 1.2).
        "--pdf-page=1",
        `--export-filename=${svgPath}`,
      ],
      workspaceDir,
      signal,
      new ConversionFailure(
        "ENGINE_FAILED",
        "This document could not be imported. It may be damaged, encrypted or use unsupported features.",
      ),
    );

    return { svgPath };
  },
};
