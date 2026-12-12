import {
  findNode,
  insertNode,
  locateNode,
  removeNode,
  updateNode,
  type NodeLocation,
} from "@/features/editor/document/tree";
import type { SVGDocument, SVGElementNode } from "@/features/editor/editor.types";

/**
 * Editor commands. Each command is plain data recording both the before and
 * after values, so applying and reverting are pure functions of the
 * document: undo/redo is deterministic and never depends on current UI state.
 */

export interface MoveObjectCommand {
  type: "move";
  nodeId: string;
  /** Translation in SVG user units of the node's parent. */
  dx: number;
  dy: number;
}

export interface ChangeFillCommand {
  type: "changeFill";
  nodeId: string;
  from: string | undefined;
  to: string | undefined;
}

export interface ChangeStrokeCommand {
  type: "changeStroke";
  nodeId: string;
  from: { stroke: string | undefined; strokeWidth: number | undefined };
  to: { stroke: string | undefined; strokeWidth: number | undefined };
}

export interface SetVisibilityCommand {
  type: "setVisibility";
  nodeId: string;
  visible: boolean;
}

export interface DeleteObjectCommand {
  type: "delete";
  /** The removed node, kept whole so undo can restore it exactly. */
  node: SVGElementNode;
  location: NodeLocation;
}

export type EditorCommand =
  | MoveObjectCommand
  | ChangeFillCommand
  | ChangeStrokeCommand
  | SetVisibilityCommand
  | DeleteObjectCommand;

function withElements(document: SVGDocument, elements: SVGElementNode[]): SVGDocument {
  return elements === document.elements ? document : { ...document, elements };
}

export function applyCommand(document: SVGDocument, command: EditorCommand): SVGDocument {
  switch (command.type) {
    case "move":
      return withElements(
        document,
        updateNode(document.elements, command.nodeId, (node) => ({
          ...node,
          offset: { x: node.offset.x + command.dx, y: node.offset.y + command.dy },
        })),
      );
    case "changeFill":
      return withElements(
        document,
        updateNode(document.elements, command.nodeId, (node) => ({
          ...node,
          paint: { ...node.paint, fill: command.to },
        })),
      );
    case "changeStroke":
      return withElements(
        document,
        updateNode(document.elements, command.nodeId, (node) => ({
          ...node,
          paint: { ...node.paint, ...command.to },
        })),
      );
    case "setVisibility":
      return withElements(
        document,
        updateNode(document.elements, command.nodeId, (node) => ({
          ...node,
          visible: command.visible,
        })),
      );
    case "delete":
      return withElements(document, removeNode(document.elements, command.node.id));
  }
}

export function revertCommand(document: SVGDocument, command: EditorCommand): SVGDocument {
  switch (command.type) {
    case "move":
      return applyCommand(document, { ...command, dx: -command.dx, dy: -command.dy });
    case "changeFill":
      return applyCommand(document, { ...command, from: command.to, to: command.from });
    case "changeStroke":
      return applyCommand(document, { ...command, from: command.to, to: command.from });
    case "setVisibility":
      return applyCommand(document, { ...command, visible: !command.visible });
    case "delete":
      return withElements(document, insertNode(document.elements, command.node, command.location));
  }
}

/**
 * Merges `next` into `previous` when both describe one continuous edit
 * (dragging a colour picker, holding an arrow key), so it is undone in one
 * step. Returns null when the commands cannot be merged.
 */
export function mergeCommands(
  previous: EditorCommand,
  next: EditorCommand,
): EditorCommand | null {
  if (previous.type === "move" && next.type === "move" && previous.nodeId === next.nodeId) {
    return { ...previous, dx: previous.dx + next.dx, dy: previous.dy + next.dy };
  }
  if (
    previous.type === "changeFill" &&
    next.type === "changeFill" &&
    previous.nodeId === next.nodeId
  ) {
    return { ...previous, to: next.to };
  }
  if (
    previous.type === "changeStroke" &&
    next.type === "changeStroke" &&
    previous.nodeId === next.nodeId
  ) {
    return { ...previous, to: next.to };
  }
  return null;
}

/** Builds a delete command for a node, or null if it does not exist. */
export function createDeleteCommand(
  document: SVGDocument,
  nodeId: string,
): DeleteObjectCommand | null {
  const node = findNode(document.elements, nodeId);
  const location = locateNode(document.elements, nodeId);
  return node && location ? { type: "delete", node, location } : null;
}

/** Short description for undo/redo tooltips. */
export function describeCommand(command: EditorCommand): string {
  switch (command.type) {
    case "move":
      return "Move";
    case "changeFill":
      return "Change fill";
    case "changeStroke":
      return "Change stroke";
    case "setVisibility":
      return command.visible ? "Show" : "Hide";
    case "delete":
      return `Delete ${command.node.name}`;
  }
}
