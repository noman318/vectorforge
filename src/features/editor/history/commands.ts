import {
  findNode,
  insertNode,
  locateNode,
  removeNode,
  setChildren,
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

export interface SetLockedCommand {
  type: "setLocked";
  nodeId: string;
  locked: boolean;
}

export interface RenameCommand {
  type: "rename";
  nodeId: string;
  from: string;
  to: string;
}

export interface DeleteObjectCommand {
  type: "delete";
  /** The removed node, kept whole so undo can restore it exactly. */
  node: SVGElementNode;
  location: NodeLocation;
}

/** Replaces a path's `d` attribute (point editing). */
export interface UpdatePathCommand {
  type: "updatePath";
  nodeId: string;
  from: string;
  to: string;
}

/**
 * Structural change to one parent's children, recorded as the full child
 * list before and after. Used for grouping (GroupObjectsCommand),
 * ungrouping, reordering and adding shapes. Restoring a snapshot is exact
 * because history is linear: when a structure command is undone, every
 * later command has already been undone.
 */
export interface StructureCommand {
  type: "structure";
  kind: "group" | "ungroup" | "reorder" | "add";
  /** Parent group, or null for the document's top level. */
  parentId: string | null;
  before: SVGElementNode[];
  after: SVGElementNode[];
}

/** Several commands applied in order and undone in reverse, as one step. */
export interface BatchCommand {
  type: "batch";
  label: string;
  commands: EditorCommand[];
}

export type EditorCommand =
  | MoveObjectCommand
  | ChangeFillCommand
  | ChangeStrokeCommand
  | SetVisibilityCommand
  | SetLockedCommand
  | RenameCommand
  | DeleteObjectCommand
  | UpdatePathCommand
  | StructureCommand
  | BatchCommand;

function withElements(document: SVGDocument, elements: SVGElementNode[]): SVGDocument {
  return elements === document.elements ? document : { ...document, elements };
}

function update(
  document: SVGDocument,
  nodeId: string,
  change: (node: SVGElementNode) => SVGElementNode,
): SVGDocument {
  return withElements(document, updateNode(document.elements, nodeId, change));
}

export function applyCommand(document: SVGDocument, command: EditorCommand): SVGDocument {
  switch (command.type) {
    case "move":
      return update(document, command.nodeId, (node) => ({
        ...node,
        offset: { x: node.offset.x + command.dx, y: node.offset.y + command.dy },
      }));
    case "changeFill":
      return update(document, command.nodeId, (node) => ({
        ...node,
        paint: { ...node.paint, fill: command.to },
      }));
    case "changeStroke":
      return update(document, command.nodeId, (node) => ({
        ...node,
        paint: { ...node.paint, ...command.to },
      }));
    case "setVisibility":
      return update(document, command.nodeId, (node) => ({ ...node, visible: command.visible }));
    case "setLocked":
      return update(document, command.nodeId, (node) => ({ ...node, locked: command.locked }));
    case "rename":
      return update(document, command.nodeId, (node) => ({ ...node, name: command.to }));
    case "updatePath":
      return update(document, command.nodeId, (node) =>
        node.type === "shape" && node.tag === "path"
          ? { ...node, geometry: { ...node.geometry, d: command.to } }
          : node,
      );
    case "delete":
      return withElements(document, removeNode(document.elements, command.node.id));
    case "structure":
      return withElements(document, setChildren(document.elements, command.parentId, command.after));
    case "batch":
      return command.commands.reduce(applyCommand, document);
  }
}

export function revertCommand(document: SVGDocument, command: EditorCommand): SVGDocument {
  switch (command.type) {
    case "move":
      return applyCommand(document, { ...command, dx: -command.dx, dy: -command.dy });
    case "changeFill":
    case "changeStroke":
    case "rename":
    case "updatePath":
      return applyCommand(document, { ...command, from: command.to, to: command.from } as EditorCommand);
    case "setVisibility":
      return applyCommand(document, { ...command, visible: !command.visible });
    case "setLocked":
      return applyCommand(document, { ...command, locked: !command.locked });
    case "delete":
      return withElements(document, insertNode(document.elements, command.node, command.location));
    case "structure":
      return withElements(document, setChildren(document.elements, command.parentId, command.before));
    case "batch":
      return command.commands.reduceRight(revertCommand, document);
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
    (previous.type === "changeFill" && next.type === "changeFill") ||
    (previous.type === "changeStroke" && next.type === "changeStroke")
  ) {
    return previous.nodeId === next.nodeId ? ({ ...previous, to: next.to } as EditorCommand) : null;
  }
  if (
    previous.type === "batch" &&
    next.type === "batch" &&
    previous.commands.length === next.commands.length
  ) {
    const merged: EditorCommand[] = [];
    for (let i = 0; i < previous.commands.length; i++) {
      const command = mergeCommands(previous.commands[i], next.commands[i]);
      if (!command) return null;
      merged.push(command);
    }
    return { ...previous, commands: merged };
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

/** Wraps several commands as one undo step; a single command is returned as is. */
export function batch(label: string, commands: EditorCommand[]): EditorCommand | null {
  if (commands.length === 0) return null;
  return commands.length === 1 ? commands[0] : { type: "batch", label, commands };
}

const STRUCTURE_LABELS: Record<StructureCommand["kind"], string> = {
  group: "Group",
  ungroup: "Ungroup",
  reorder: "Reorder",
  add: "Add shape",
};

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
    case "setLocked":
      return command.locked ? "Lock" : "Unlock";
    case "rename":
      return "Rename";
    case "delete":
      return `Delete ${command.node.name}`;
    case "updatePath":
      return "Edit points";
    case "structure":
      return STRUCTURE_LABELS[command.kind];
    case "batch":
      return command.label;
  }
}
