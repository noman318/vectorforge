import "server-only";
import { DOCUMENT_LIMITS, UPLOAD_LIMITS } from "@/lib/config/limits";
import { sanitizeSvgMarkup, UnsafeSvgError } from "@/server/conversion/sanitize/svg-sanitizer";
import { readSvgSize } from "@/server/conversion/optimize/svg-dimensions";
import type { DocumentInputFormat, UploadErrorCode } from "@/types/conversion";

export type DocumentValidationResult =
  | { ok: true; format: DocumentInputFormat; width: number | null; height: number | null }
  | { ok: false; code: UploadErrorCode; message: string };

const MB = 1024 * 1024;
/** Bytes inspected when sniffing a document type. */
const SNIFF_BYTES = 4096;

function reject(code: UploadErrorCode, message: string): DocumentValidationResult {
  return { ok: false, code, message };
}

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot + 1).toLowerCase();
}

/** True if the text, after a BOM, XML prolog, comments and DOCTYPE, opens an <svg> root. */
function looksLikeSvg(head: string): boolean {
  let text = head.replace(/^﻿/, "").trimStart();
  for (;;) {
    if (text.startsWith("<?xml")) text = text.slice(text.indexOf("?>") + 2).trimStart();
    else if (text.startsWith("<!--")) text = text.slice(text.indexOf("-->") + 3).trimStart();
    else if (text.startsWith("<!DOCTYPE")) text = text.slice(text.indexOf(">") + 1).trimStart();
    else break;
    if (text.length === 0) return false;
  }
  return /^<svg[\s>]/.test(text);
}

const DOS_EPS_MAGIC = [0xc5, 0xd0, 0xd3, 0xc6];

/**
 * Identifies a vector/document upload from its content. The file name is
 * used only to tell a PDF-compatible Illustrator file from a plain PDF.
 */
export function detectDocumentFormat(
  data: Buffer,
  filename: string,
): DocumentInputFormat | "legacy-ai" | "postscript" | null {
  const head = data.subarray(0, SNIFF_BYTES).toString("latin1");

  // PDF allows leading bytes before the header; PDF-compatible AI files are PDFs.
  if (head.includes("%PDF-")) return extensionOf(filename) === "ai" ? "ai" : "pdf";

  if (DOS_EPS_MAGIC.every((byte, i) => data[i] === byte)) return "eps";
  if (head.startsWith("%!PS-Adobe-")) {
    const lineEnd = head.search(/[\r\n]/);
    const firstLine = lineEnd === -1 ? head : head.slice(0, lineEnd);
    if (/EPSF-/.test(firstLine)) return "eps";
    // Pre-CS Illustrator files are PostScript without a PDF part.
    if (/%%Creator:[^\r\n]*Illustrator/i.test(head) || extensionOf(filename) === "ai") {
      return "legacy-ai";
    }
    return "postscript";
  }

  if (looksLikeSvg(data.subarray(0, SNIFF_BYTES).toString("utf8"))) return "svg";
  return null;
}

/**
 * Validates a vector/document upload. SVGs are fully parsed and sanitised
 * here so malformed or hostile files are rejected immediately; PDF, EPS and
 * AI files are validated by Inkscape in the worker.
 */
export async function validateDocument(
  data: Buffer,
  filename: string,
): Promise<DocumentValidationResult | null> {
  const format = detectDocumentFormat(data, filename);
  if (format === null) return null;

  if (format === "legacy-ai") {
    return reject(
      "UNSUPPORTED_FORMAT",
      "This Illustrator file has no PDF part. Re-save it with “Create PDF Compatible File” enabled.",
    );
  }
  if (format === "postscript") {
    return reject("UNSUPPORTED_FORMAT", "Plain PostScript files are not supported. Upload EPS or PDF.");
  }

  if (data.length > UPLOAD_LIMITS.maxFileSizeBytes) {
    return reject("FILE_TOO_LARGE", `The file exceeds the ${UPLOAD_LIMITS.maxFileSizeBytes / MB} MB limit.`);
  }

  if (format !== "svg") return { ok: true, format, width: null, height: null };

  if (data.length > DOCUMENT_LIMITS.maxSvgBytes) {
    return reject("FILE_TOO_LARGE", `SVG files are limited to ${DOCUMENT_LIMITS.maxSvgBytes / MB} MB.`);
  }
  try {
    const { svg } = await sanitizeSvgMarkup(data.toString("utf8"));
    const size = readSvgSize(svg);
    return { ok: true, format, width: size?.width ?? null, height: size?.height ?? null };
  } catch (error) {
    if (error instanceof UnsafeSvgError) return reject("CORRUPT_IMAGE", error.message);
    throw error;
  }
}
