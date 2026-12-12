import { composeTransform } from "@/features/editor/document/serialize-svg";
import {
  findNode,
  flattenIds,
  getChildren,
  locateNode,
  normalizeSelection,
} from "@/features/editor/document/tree";
import type {
  GroupNode,
  PaintAttributes,
  SVGDocument,
  SVGElementNode,
} from "@/features/editor/editor.types";
import {
  applyCommand,
  batch,
  createDeleteCommand,
  type EditorCommand,
  type StructureCommand,
} from "@/features/editor/history/commands";

/**
 * Builders that turn a selection into commands. Each works on the IDs as
 * given but normalises them first (missing IDs and IDs inside another
 * selected group are dropped), so nothing is applied twice.
 */

export function createNodeId(): string {
  return `e-${crypto.randomUUID()}`;
}

/** "Group 3": the next free number for a label prefix. */
function nextName(document: SVGDocument, prefix: string): string {
  let count = 0;
  const walk = (nodes: readonly SVGElementNode[]) => {
    for (const node of nodes) {
      if (node.name.startsWith(`${prefix} `)) count++;
      if (node.type === "group") walk(node.children);
    }
  };
  walk(document.elements);
  return `${prefix} ${count + 1}`;
}

export function createMoveCommand(
  document: SVGDocument,
  ids: readonly string[],
  dx: number,
  dy: number,
): EditorCommand | null {
  return batch(
    "Move",
    normalizeSelection(document.elements, ids).map((nodeId) => ({ type: "move", nodeId, dx, dy })),
  );
}

/**
 * Deletes several nodes. Each delete's location is computed after the
 * previous ones are applied, so reverting them in reverse order restores
 * every node to its exact place.
 */
export function createDeleteManyCommand(
  document: SVGDocument,
  ids: readonly string[],
): EditorCommand | null {
  const commands: EditorCommand[] = [];
  let working = document;
  for (const id of normalizeSelection(document.elements, ids)) {
    const command = createDeleteCommand(working, id);
    if (!command) continue;
    commands.push(command);
    working = applyCommand(working, command);
  }
  return batch(`Delete ${commands.length} objects`, commands);
}

export function createFillCommand(
  document: SVGDocument,
  ids: readonly string[],
  fill: string | undefined,
): EditorCommand | null {
  const commands: EditorCommand[] = [];
  for (const id of normalizeSelection(document.elements, ids)) {
    const node = findNode(document.elements, id);
    if (node && node.type !== "raw") {
      commands.push({ type: "changeFill", nodeId: id, from: node.paint.fill, to: fill });
    }
  }
  return batch("Change fill", commands);
}

export function createStrokeCommand(
  document: SVGDocument,
  ids: readonly string[],
  change: (paint: PaintAttributes) => { stroke: string | undefined; strokeWidth: number | undefined },
): EditorCommand | null {
  const commands: EditorCommand[] = [];
  for (const id of normalizeSelection(document.elements, ids)) {
    const node = findNode(document.elements, id);
    if (node && node.type !== "raw") {
      commands.push({
        type: "changeStroke",
        nodeId: id,
        from: { stroke: node.paint.stroke, strokeWidth: node.paint.strokeWidth },
        to: change(node.paint),
      });
    }
  }
  return batch("Change stroke", commands);
}

/** Parent shared by every ID, or undefined if they have different parents. */
function sharedParent(document: SVGDocument, ids: readonly string[]): string | null | undefined {
  let parent: string | null | undefined;
  for (const id of ids) {
    const location = locateNode(document.elements, id);
    if (!location) return undefined;
    if (parent === undefined) parent = location.parentId;
    else if (parent !== location.parentId) return undefined;
  }
  return parent;
}

/**
 * Groups sibling nodes. The group takes the place of the topmost member so
 * the stacking order of everything else is unchanged. Returns null when the
 * nodes do not share a parent.
 */
export function createGroupCommand(
  document: SVGDocument,
  ids: readonly string[],
  groupId: string,
): StructureCommand | null {
  const members = normalizeSelection(document.elements, ids);
  if (members.length === 0) return null;
  const parentId = sharedParent(document, members);
  if (parentId === undefined) return null;

  const before = [...(getChildren(document.elements, parentId) ?? [])];
  const selected = new Set(members);
  const children = before.filter((node) => selected.has(node.id));
  const topIndex = Math.max(...before.map((node, index) => (selected.has(node.id) ? index : -1)));

  const group: GroupNode = {
    id: groupId,
    type: "group",
    name: nextName(document, "Group"),
    visible: true,
    locked: false,
    offset: { x: 0, y: 0 },
    paint: {},
    children,
  };

  const after: SVGElementNode[] = [];
  before.forEach((node, index) => {
    if (!selected.has(node.id)) after.push(node);
    if (index === topIndex) after.push(group);
  });
  return { type: "structure", kind: "group", parentId, before, after };
}

/**
 * Moves a group's transform and paint onto its children so they look the
 * same without the group.
 */
function liftOutOfGroup(child: SVGElementNode, group: GroupNode): SVGElementNode {
  const outer = composeTransform(group.offset, group.transform);
  const inner = composeTransform(child.offset, child.transform);
  const transform = [outer, inner].filter(Boolean).join(" ") || undefined;
  const opacity =
    group.paint.opacity === undefined
      ? child.paint.opacity
      : (child.paint.opacity ?? 1) * group.paint.opacity;
  return {
    ...child,
    transform,
    offset: { x: 0, y: 0 },
    visible: child.visible && group.visible,
    locked: child.locked || group.locked,
    // Children inherit unset paint from the group; make that explicit.
    paint: {
      fill: child.paint.fill ?? group.paint.fill,
      stroke: child.paint.stroke ?? group.paint.stroke,
      strokeWidth: child.paint.strokeWidth ?? group.paint.strokeWidth,
      fillRule: child.paint.fillRule ?? group.paint.fillRule,
      opacity,
    },
  };
}

/** Ungroups every selected group, keeping children where they appear. */
export function createUngroupCommand(
  document: SVGDocument,
  ids: readonly string[],
): EditorCommand | null {
  const commands: EditorCommand[] = [];
  let working = document;
  for (const id of normalizeSelection(document.elements, ids)) {
    const group = findNode(working.elements, id);
    const location = locateNode(working.elements, id);
    if (group?.type !== "group" || !location) continue;
    const before = [...(getChildren(working.elements, location.parentId) ?? [])];
    const after = before.flatMap((node) =>
      node.id === id ? group.children.map((child) => liftOutOfGroup(child, group)) : [node],
    );
    const command: StructureCommand = {
      type: "structure",
      kind: "ungroup",
      parentId: location.parentId,
      before,
      after,
    };
    commands.push(command);
    working = applyCommand(working, command);
  }
  return batch("Ungroup", commands);
}

export type ArrangeDirection = "forward" | "backward" | "front" | "back";

function reorder(
  children: readonly SVGElementNode[],
  selected: ReadonlySet<string>,
  direction: ArrangeDirection,
): SVGElementNode[] {
  const list = [...children];
  if (direction === "front") {
    return [...list.filter((n) => !selected.has(n.id)), ...list.filter((n) => selected.has(n.id))];
  }
  if (direction === "back") {
    return [...list.filter((n) => selected.has(n.id)), ...list.filter((n) => !selected.has(n.id))];
  }
  if (direction === "forward") {
    for (let i = list.length - 2; i >= 0; i--) {
      if (selected.has(list[i].id) && !selected.has(list[i + 1].id)) {
        [list[i], list[i + 1]] = [list[i + 1], list[i]];
      }
    }
  } else {
    for (let i = 1; i < list.length; i++) {
      if (selected.has(list[i].id) && !selected.has(list[i - 1].id)) {
        [list[i], list[i - 1]] = [list[i - 1], list[i]];
      }
    }
  }
  return list;
}

/** Changes stacking order within each affected parent. */
export function createArrangeCommand(
  document: SVGDocument,
  ids: readonly string[],
  direction: ArrangeDirection,
): EditorCommand | null {
  const byParent = new Map<string | null, Set<string>>();
  for (const id of normalizeSelection(document.elements, ids)) {
    const location = locateNode(document.elements, id);
    if (!location) continue;
    const set = byParent.get(location.parentId) ?? new Set<string>();
    set.add(id);
    byParent.set(location.parentId, set);
  }

  const commands: EditorCommand[] = [];
  for (const [parentId, selected] of byParent) {
    const before = [...(getChildren(document.elements, parentId) ?? [])];
    const after = reorder(before, selected, direction);
    if (after.some((node, index) => node !== before[index])) {
      commands.push({ type: "structure", kind: "reorder", parentId, before, after });
    }
  }
  return batch("Reorder", commands);
}

/** Adds a node on top of the document's top level. */
export function createAddCommand(document: SVGDocument, node: SVGElementNode): StructureCommand {
  return {
    type: "structure",
    kind: "add",
    parentId: null,
    before: document.elements,
    after: [...document.elements, node],
  };
}

export { nextName };

/** Every unlocked, visible top-level node ID, for "select all". */
export function selectableTopLevelIds(document: SVGDocument): string[] {
  return document.elements.filter((node) => node.visible && !node.locked).map((node) => node.id);
}

export { flattenIds };
