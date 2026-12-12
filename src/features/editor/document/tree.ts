import type { SVGElementNode } from "@/features/editor/editor.types";

/** Location of a node: its parent group (null for top level) and index. */
export interface NodeLocation {
  parentId: string | null;
  index: number;
}

export function findNode(
  nodes: readonly SVGElementNode[],
  id: string,
): SVGElementNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.type === "group") {
      const found = findNode(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

export function locateNode(
  nodes: readonly SVGElementNode[],
  id: string,
  parentId: string | null = null,
): NodeLocation | null {
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    if (node.id === id) return { parentId, index };
    if (node.type === "group") {
      const found = locateNode(node.children, id, node.id);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Returns a new tree with `update` applied to the node with `id`. Untouched
 * branches keep their identity, so memoised components skip re-rendering.
 */
export function updateNode(
  nodes: SVGElementNode[],
  id: string,
  update: (node: SVGElementNode) => SVGElementNode,
): SVGElementNode[] {
  let changed = false;
  const next = nodes.map((node) => {
    if (node.id === id) {
      changed = true;
      return update(node);
    }
    if (node.type === "group") {
      const children = updateNode(node.children, id, update);
      if (children !== node.children) {
        changed = true;
        return { ...node, children };
      }
    }
    return node;
  });
  return changed ? next : nodes;
}

export function removeNode(nodes: SVGElementNode[], id: string): SVGElementNode[] {
  let changed = false;
  const next: SVGElementNode[] = [];
  for (const node of nodes) {
    if (node.id === id) {
      changed = true;
      continue;
    }
    if (node.type === "group") {
      const children = removeNode(node.children, id);
      if (children !== node.children) {
        changed = true;
        next.push({ ...node, children });
        continue;
      }
    }
    next.push(node);
  }
  return changed ? next : nodes;
}

export function insertNode(
  nodes: SVGElementNode[],
  node: SVGElementNode,
  location: NodeLocation,
): SVGElementNode[] {
  if (location.parentId === null) {
    const next = [...nodes];
    next.splice(location.index, 0, node);
    return next;
  }
  return updateNode(nodes, location.parentId, (parent) => {
    if (parent.type !== "group") return parent;
    const children = [...parent.children];
    children.splice(location.index, 0, node);
    return { ...parent, children };
  });
}

/** ID of the top-level node containing `id` (itself if top level). */
export function topLevelAncestorId(
  nodes: readonly SVGElementNode[],
  id: string,
): string | null {
  for (const node of nodes) {
    if (node.id === id) return node.id;
    if (node.type === "group" && findNode(node.children, id)) return node.id;
  }
  return null;
}

export function countNodes(nodes: readonly SVGElementNode[]): number {
  let count = 0;
  for (const node of nodes) {
    count++;
    if (node.type === "group") count += countNodes(node.children);
  }
  return count;
}

/** Children of `parentId`, or the top-level nodes for null. */
export function getChildren(
  nodes: readonly SVGElementNode[],
  parentId: string | null,
): readonly SVGElementNode[] | null {
  if (parentId === null) return nodes;
  const parent = findNode(nodes, parentId);
  return parent?.type === "group" ? parent.children : null;
}

/** Returns a new tree with the children of `parentId` replaced. */
export function setChildren(
  nodes: SVGElementNode[],
  parentId: string | null,
  children: SVGElementNode[],
): SVGElementNode[] {
  if (parentId === null) return children;
  return updateNode(nodes, parentId, (parent) =>
    parent.type === "group" ? { ...parent, children } : parent,
  );
}

/** True if `ancestorId` contains `id` at any depth. */
export function isAncestor(
  nodes: readonly SVGElementNode[],
  ancestorId: string,
  id: string,
): boolean {
  const ancestor = findNode(nodes, ancestorId);
  return ancestor?.type === "group" && findNode(ancestor.children, id) !== null;
}

/**
 * Drops IDs that no longer exist and IDs inside another selected group, so
 * an operation never applies twice to the same content.
 */
export function normalizeSelection(
  nodes: readonly SVGElementNode[],
  ids: readonly string[],
): string[] {
  const existing = ids.filter((id) => findNode(nodes, id) !== null);
  return existing.filter((id) => !existing.some((other) => other !== id && isAncestor(nodes, other, id)));
}

/** All node IDs in paint order (depth-first). */
export function flattenIds(nodes: readonly SVGElementNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    ids.push(node.id);
    if (node.type === "group") ids.push(...flattenIds(node.children));
  }
  return ids;
}
