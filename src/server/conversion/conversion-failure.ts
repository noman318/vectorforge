import "server-only";
import type { ConversionErrorCode } from "@/types/conversion";

/**
 * An expected conversion failure with a user-facing message.
 *
 * `retryable: false` means retrying cannot help (unsupported input, timeout,
 * missing engine); the job is failed immediately instead of using up retries.
 * Errors that are not a `ConversionFailure` are treated as transient.
 */
export class ConversionFailure extends Error {
  readonly code: ConversionErrorCode;
  readonly retryable: boolean;

  constructor(code: ConversionErrorCode, message: string, options: { retryable?: boolean } = {}) {
    super(message);
    this.name = "ConversionFailure";
    this.code = code;
    this.retryable = options.retryable ?? false;
  }
}
