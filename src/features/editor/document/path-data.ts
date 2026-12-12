import svgpath from "svgpath";
import { formatNumber } from "@/features/editor/document/serialize-svg";

/**
 * Editable path model for point editing.
 *
 * Path data is normalised to absolute M, L, C, Q, A and Z commands (H/V
 * become L, S/T are expanded) so every segment has explicit coordinates.
 */

export type PathSegment =
  | { cmd: "M" | "L"; x: number; y: number }
  | { cmd: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { cmd: "Q"; x1: number; y1: number; x: number; y: number }
  | {
      cmd: "A";
      rx: number;
      ry: number;
      rotation: number;
      largeArc: number;
      sweep: number;
      x: number;
      y: number;
    }
  | { cmd: "Z" };

export interface Point {
  x: number;
  y: number;
}

/** A draggable point: a segment end (anchor) or a curve control point. */
export type PathHandle =
  | { kind: "anchor"; segment: number }
  | { kind: "control"; segment: number; which: 1 | 2 };

export function parsePathData(d: string): PathSegment[] {
  const segments: PathSegment[] = [];
  let x = 0;
  let y = 0;
  for (const segment of svgpath(d).abs().unshort().segments) {
    const [cmd, ...v] = segment as [string, ...number[]];
    switch (cmd) {
      case "M":
      case "L":
        segments.push({ cmd, x: v[0], y: v[1] });
        [x, y] = [v[0], v[1]];
        break;
      case "H":
        segments.push({ cmd: "L", x: v[0], y });
        x = v[0];
        break;
      case "V":
        segments.push({ cmd: "L", x, y: v[0] });
        y = v[0];
        break;
      case "C":
        segments.push({ cmd: "C", x1: v[0], y1: v[1], x2: v[2], y2: v[3], x: v[4], y: v[5] });
        [x, y] = [v[4], v[5]];
        break;
      case "Q":
        segments.push({ cmd: "Q", x1: v[0], y1: v[1], x: v[2], y: v[3] });
        [x, y] = [v[2], v[3]];
        break;
      case "A":
        segments.push({
          cmd: "A",
          rx: v[0],
          ry: v[1],
          rotation: v[2],
          largeArc: v[3],
          sweep: v[4],
          x: v[5],
          y: v[6],
        });
        [x, y] = [v[5], v[6]];
        break;
      case "Z":
      case "z":
        segments.push({ cmd: "Z" });
        break;
    }
  }
  return segments;
}

export function serializePathData(segments: readonly PathSegment[]): string {
  const n = formatNumber;
  return segments
    .map((s) => {
      switch (s.cmd) {
        case "M":
        case "L":
          return `${s.cmd}${n(s.x)} ${n(s.y)}`;
        case "C":
          return `C${n(s.x1)} ${n(s.y1)} ${n(s.x2)} ${n(s.y2)} ${n(s.x)} ${n(s.y)}`;
        case "Q":
          return `Q${n(s.x1)} ${n(s.y1)} ${n(s.x)} ${n(s.y)}`;
        case "A":
          return `A${n(s.rx)} ${n(s.ry)} ${n(s.rotation)} ${s.largeArc} ${s.sweep} ${n(s.x)} ${n(s.y)}`;
        case "Z":
          return "Z";
      }
    })
    .join("");
}

export function handlePosition(segments: readonly PathSegment[], handle: PathHandle): Point | null {
  const s = segments[handle.segment];
  if (!s || s.cmd === "Z") return null;
  if (handle.kind === "anchor") return { x: s.x, y: s.y };
  if (s.cmd === "C") return handle.which === 1 ? { x: s.x1, y: s.y1 } : { x: s.x2, y: s.y2 };
  if (s.cmd === "Q") return { x: s.x1, y: s.y1 };
  return null;
}

/** Index of the M segment starting the subpath that contains `index`. */
function subpathStart(segments: readonly PathSegment[], index: number): number {
  for (let i = index; i >= 0; i--) if (segments[i].cmd === "M") return i;
  return 0;
}

/** Index of the last drawing segment of the subpath starting at `start`. */
function subpathEnd(segments: readonly PathSegment[], start: number): number {
  let end = start;
  for (let i = start + 1; i < segments.length && segments[i].cmd !== "M"; i++) {
    if (segments[i].cmd !== "Z") end = i;
  }
  return end;
}

function isClosed(segments: readonly PathSegment[], start: number): boolean {
  for (let i = start + 1; i < segments.length && segments[i].cmd !== "M"; i++) {
    if (segments[i].cmd === "Z") return true;
  }
  return false;
}

const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

/**
 * Moves a handle by (dx, dy) in the path's own coordinates.
 *
 * Moving an anchor carries its in-handle (this segment's second control)
 * and out-handle (the next segment's first control) along, as design tools
 * do. In a closed subpath whose last segment ends on the starting point,
 * the start and that end move together.
 */
export function moveHandle(
  segments: readonly PathSegment[],
  handle: PathHandle,
  dx: number,
  dy: number,
): PathSegment[] {
  const next = segments.map((s) => ({ ...s })) as PathSegment[];
  const shift = (i: number, key: "" | "1" | "2") => {
    const s = next[i] as Record<string, number | string>;
    if (typeof s[`x${key}`] === "number") {
      s[`x${key}`] = (s[`x${key}`] as number) + dx;
      s[`y${key}`] = (s[`y${key}`] as number) + dy;
    }
  };

  if (handle.kind === "control") {
    shift(handle.segment, handle.which === 1 ? "1" : "2");
    return next;
  }

  const anchors = new Set([handle.segment]);
  const start = subpathStart(segments, handle.segment);
  const end = subpathEnd(segments, start);
  const startSeg = segments[start];
  const endSeg = segments[end];
  if (
    isClosed(segments, start) &&
    end !== start &&
    startSeg.cmd !== "Z" &&
    endSeg.cmd !== "Z" &&
    same(startSeg, endSeg) &&
    (handle.segment === start || handle.segment === end)
  ) {
    anchors.add(start).add(end);
  }

  for (const i of anchors) {
    shift(i, "");
    if (next[i].cmd === "C") shift(i, "2");
    const following = next[i + 1];
    if (following?.cmd === "C") shift(i + 1, "1");
  }
  return next;
}

/**
 * Removes an anchor. The segment ending at it is dropped and the following
 * segment now starts from the previous anchor. Returns null when the
 * subpath would have fewer than two anchors left.
 */
export function deleteAnchor(segments: readonly PathSegment[], index: number): PathSegment[] | null {
  const target = segments[index];
  if (!target || target.cmd === "Z") return null;
  const start = subpathStart(segments, index);
  let anchorsInSubpath = 1;
  for (let i = start + 1; i < segments.length && segments[i].cmd !== "M"; i++) {
    if (segments[i].cmd !== "Z") anchorsInSubpath++;
  }
  if (anchorsInSubpath <= 2) return null;

  const next = segments.map((s) => ({ ...s })) as PathSegment[];
  if (target.cmd === "M") {
    // The next segment's end becomes the new start of the subpath.
    const following = next[index + 1];
    if (!following || following.cmd === "Z" || following.cmd === "M") return null;
    next.splice(index, 2, { cmd: "M", x: following.x, y: following.y });
    return next;
  }
  next.splice(index, 1);
  return next;
}

/** All handles of a path for display, in segment order. */
export function listHandles(segments: readonly PathSegment[]): PathHandle[] {
  const handles: PathHandle[] = [];
  segments.forEach((s, segment) => {
    if (s.cmd === "C") {
      handles.push({ kind: "control", segment, which: 1 }, { kind: "control", segment, which: 2 });
    } else if (s.cmd === "Q") {
      handles.push({ kind: "control", segment, which: 1 });
    }
    if (s.cmd !== "Z") handles.push({ kind: "anchor", segment });
  });
  return handles;
}

/** Anchor a control point belongs to, for drawing handle lines. */
export function controlAnchor(segments: readonly PathSegment[], handle: PathHandle): Point | null {
  if (handle.kind !== "control") return null;
  if (handle.which === 2 || segments[handle.segment]?.cmd === "Q") {
    return handlePosition(segments, { kind: "anchor", segment: handle.segment });
  }
  // A segment's first control belongs to the previous anchor.
  for (let i = handle.segment - 1; i >= 0; i--) {
    const position = handlePosition(segments, { kind: "anchor", segment: i });
    if (position) return position;
  }
  return null;
}
