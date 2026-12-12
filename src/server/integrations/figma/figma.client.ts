import "server-only";
import { DOCUMENT_LIMITS } from "@/lib/config/limits";
import { getServerEnv } from "@/server/config/env";

const REQUEST_TIMEOUT_MS = 20_000;

export class FigmaError extends Error {
  constructor(
    readonly code: "INVALID_TOKEN" | "NOT_FOUND" | "RATE_LIMITED" | "BAD_LINK" | "UNAVAILABLE" | "TOO_LARGE",
    message: string,
  ) {
    super(message);
    this.name = "FigmaError";
  }
}

/** File key and optional node ID from a figma.com link. */
export interface FigmaLink {
  fileKey: string;
  nodeId: string | null;
}

/**
 * Parses links such as https://www.figma.com/design/KEY/Name?node-id=1-2.
 * Local `.fig` files are not supported by the Figma REST API, so only
 * figma.com links are accepted.
 */
export function parseFigmaLink(input: string): FigmaLink {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new FigmaError("BAD_LINK", "Paste a link to a Figma file, e.g. https://www.figma.com/design/…");
  }
  if (url.protocol !== "https:" || !/^(www\.)?figma\.com$/.test(url.hostname)) {
    throw new FigmaError("BAD_LINK", "Only figma.com file links can be imported.");
  }
  const match = /^\/(?:file|design|proto|board)\/([A-Za-z0-9]{10,64})(?:\/|$)/.exec(url.pathname);
  if (!match) throw new FigmaError("BAD_LINK", "This doesn't look like a Figma file link.");

  // Links encode node IDs as "1-2"; the API expects "1:2".
  const node = url.searchParams.get("node-id");
  const nodeId = node && /^\d+[-:]\d+$/.test(node) ? node.replace("-", ":") : null;
  return { fileKey: match[1], nodeId };
}

async function figmaFetch<T>(token: string, path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${getServerEnv().FIGMA_API_BASE}${path}`, {
      headers: { "X-Figma-Token": token },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new FigmaError("UNAVAILABLE", "Figma could not be reached. Try again shortly.");
  }
  if (response.status === 403 || response.status === 401) {
    throw new FigmaError("INVALID_TOKEN", "Figma rejected the access token. Reconnect Figma in Settings.");
  }
  if (response.status === 404) {
    throw new FigmaError("NOT_FOUND", "The file was not found, or this Figma account cannot open it.");
  }
  if (response.status === 429) {
    throw new FigmaError("RATE_LIMITED", "Figma is rate limiting requests. Try again in a minute.");
  }
  if (!response.ok) throw new FigmaError("UNAVAILABLE", `Figma returned an error (${response.status}).`);
  return (await response.json()) as T;
}

export async function getFigmaUser(token: string): Promise<{ handle: string }> {
  const me = await figmaFetch<{ handle?: string; email?: string }>(token, "/v1/me");
  return { handle: me.handle ?? me.email ?? "Figma user" };
}

interface FigmaNode {
  id: string;
  name: string;
  type: string;
  children?: FigmaNode[];
}

/** Node types that render as standalone artwork. */
const EXPORTABLE_TYPES = new Set(["FRAME", "COMPONENT", "COMPONENT_SET", "GROUP", "SECTION", "INSTANCE"]);

/**
 * Nodes to import: the linked node, or the exportable top-level nodes of
 * the file's first page (at most `limit`).
 */
export async function resolveImportNodes(
  token: string,
  link: FigmaLink,
  limit: number,
): Promise<{ fileName: string; nodes: { id: string; name: string }[]; truncated: boolean }> {
  if (link.nodeId) {
    const result = await figmaFetch<{ name: string; nodes: Record<string, { document?: FigmaNode } | null> }>(
      token,
      `/v1/files/${link.fileKey}/nodes?ids=${encodeURIComponent(link.nodeId)}&depth=1`,
    );
    const node = result.nodes[link.nodeId]?.document;
    if (!node) throw new FigmaError("NOT_FOUND", "The linked frame was not found in this file.");
    return { fileName: result.name, nodes: [{ id: node.id, name: node.name }], truncated: false };
  }

  const file = await figmaFetch<{ name: string; document: FigmaNode }>(token, `/v1/files/${link.fileKey}?depth=2`);
  const page = file.document.children?.[0];
  const candidates = (page?.children ?? []).filter((node) => EXPORTABLE_TYPES.has(node.type));
  return {
    fileName: file.name,
    nodes: candidates.slice(0, limit).map(({ id, name }) => ({ id, name })),
    truncated: candidates.length > limit,
  };
}

/** True for hosts Figma serves rendered images from (and the API host itself). */
function isAllowedImageUrl(url: URL): boolean {
  const api = new URL(getServerEnv().FIGMA_API_BASE);
  if (url.origin === api.origin) return true;
  return (
    url.protocol === "https:" &&
    (url.hostname.endsWith(".figma.com") || url.hostname.endsWith(".amazonaws.com"))
  );
}

/**
 * Renders nodes as SVG through the Figma images API and downloads them.
 * Download URLs come from Figma's response, so they are restricted to
 * Figma's image hosts (SSRF protection) and capped in size.
 */
export async function exportNodesAsSvg(
  token: string,
  fileKey: string,
  ids: readonly string[],
): Promise<Map<string, Buffer>> {
  const result = await figmaFetch<{ err: string | null; images: Record<string, string | null> }>(
    token,
    `/v1/images/${fileKey}?ids=${encodeURIComponent(ids.join(","))}&format=svg&svg_outline_text=true`,
  );
  if (result.err) throw new FigmaError("UNAVAILABLE", `Figma could not render the frames: ${result.err}`);

  const files = new Map<string, Buffer>();
  for (const id of ids) {
    const href = result.images[id];
    if (!href) continue;
    const url = new URL(href);
    if (!isAllowedImageUrl(url)) throw new FigmaError("UNAVAILABLE", "Figma returned an unexpected image location.");

    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), redirect: "error" });
    } catch {
      throw new FigmaError("UNAVAILABLE", "A rendered frame could not be downloaded from Figma.");
    }
    if (!response.ok) throw new FigmaError("UNAVAILABLE", "A rendered frame could not be downloaded from Figma.");
    const declared = Number(response.headers.get("content-length"));
    if (declared > DOCUMENT_LIMITS.maxSvgBytes) throw new FigmaError("TOO_LARGE", "A frame is too large to import.");
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > DOCUMENT_LIMITS.maxSvgBytes) throw new FigmaError("TOO_LARGE", "A frame is too large to import.");
    files.set(id, data);
  }
  return files;
}
