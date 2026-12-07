import "server-only";
import { spawn } from "node:child_process";
import type { VtracerConfig } from "@/server/conversion/engines/raster/vtracer.config";
import { ConversionFailure } from "@/server/conversion/conversion-failure";

/**
 * Child-process script. Kept inline so no separate file has to be resolved
 * at runtime. Arguments: module path, raw RGBA path, width, height, config
 * JSON, output path.
 */
const RUNNER = `
const fs = require("node:fs");
const [modulePath, rawPath, width, height, configJson, outPath] = process.argv.slice(1);
const { vectorizeRaw } = require(modulePath);
vectorizeRaw(fs.readFileSync(rawPath), { width: Number(width), height: Number(height) }, JSON.parse(configJson))
  .then((svg) => fs.writeFileSync(outPath, svg))
  .catch((error) => {
    process.stderr.write(String((error && error.stack) || error));
    process.exit(1);
  });
`;

const STDERR_LIMIT = 4_000;

/**
 * Runs VTracer in a separate Node process.
 *
 * The native binding ignores `AbortSignal` once tracing has started, so an
 * in-process call could keep a CPU core busy long after a job was cancelled
 * or timed out. A child process can be killed outright.
 */
export function runVtracer(input: {
  rawPath: string;
  width: number;
  height: number;
  config: VtracerConfig;
  outPath: string;
  signal: AbortSignal;
}): Promise<void> {
  const { signal } = input;
  signal.throwIfAborted();

  const modulePath = require.resolve("@neplex/vectorizer");

  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "-e",
        RUNNER,
        modulePath,
        input.rawPath,
        String(input.width),
        String(input.height),
        JSON.stringify(input.config),
        input.outPath,
      ],
      { stdio: ["ignore", "ignore", "pipe"], windowsHide: true },
    );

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

    child.on("error", (error) => {
      signal.removeEventListener("abort", onAbort);
      reject(error);
    });

    child.on("exit", (code) => {
      signal.removeEventListener("abort", onAbort);
      if (signal.aborted) return; // already rejected by onAbort
      if (code === 0) {
        resolve();
        return;
      }
      console.error(`[vtracer] exited with code ${code}: ${stderr}`);
      reject(new ConversionFailure("ENGINE_FAILED", "The tracing engine failed to process this image."));
    });
  });
}
