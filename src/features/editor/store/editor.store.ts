/**
 * Editor store — state of the SVG editor at `/editor/[jobId]`.
 *
 * Owns:
 *   - The editor document model being edited, and which conversion it came
 *     from.
 *   - Selection (one or more nodes), point-editing state, active tool, view
 *     (zoom and pan) and the before/after comparison toggle.
 *   - Undo/redo history as a list of command objects.
 *
 * Must NOT own:
 *   - Transient pointer state (drag positions, marquee rectangle, shape
 *     being drawn, point being dragged, hover). The canvas keeps those
 *     locally and commits a single command when the gesture ends.
 *   - SVG markup or raster data. Markup is parsed into the model on load and
 *     produced from it on export; images are fetched by URL.
 *   - The conversion record itself, which stays server-owned.
 *
 * Used by:
 *   - `EditorWorkspace` (load, reset), `EditorCanvas` (view, selection,
 *     commands), `EditorToolbar`, `LayersPanel`, `PropertiesPanel` and
 *     `useEditorShortcuts`.
 *
 * Not persisted: documents are never persisted client-side (§11).
 * Client-only: never import this from a Server Component or `src/server/`.
 */

import { create } from "zustand";
import { devtools } from "zustand/middleware";
import {
  createArrangeCommand,
  createDeleteManyCommand,
  createGroupCommand,
  createNodeId,
  createUngroupCommand,
  selectableTopLevelIds,
  type ArrangeDirection,
} from "@/features/editor/document/operations";
import {
  deleteAnchor,
  parsePathData,
  serializePathData,
  type PathHandle,
} from "@/features/editor/document/path-data";
import { findNode, normalizeSelection } from "@/features/editor/document/tree";
import type { EditorTool, SVGDocument, SVGElementNode } from "@/features/editor/editor.types";
import {
  applyCommand,
  mergeCommands,
  revertCommand,
  type EditorCommand,
} from "@/features/editor/history/commands";

/** Zoom is a scale factor: screen px per document px (1 = actual size). */
export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 64;
/** Screen px kept free around the document when fitting to the viewport. */
const FIT_PADDING = 32;
/** Oldest history entries are dropped beyond this many. */
const HISTORY_LIMIT = 200;
/** Commands with the same merge key within this window become one entry. */
const MERGE_WINDOW_MS = 800;

interface HistoryEntry {
  command: EditorCommand;
  /** Groups continuous edits (e.g. a colour drag); see `execute`. */
  mergeKey?: string;
  /** `Date.now()` of the last command merged into this entry. */
  at: number;
}

interface Point {
  x: number;
  y: number;
}

interface EditorState {
  /** Document being edited; null until `load` runs. */
  document: SVGDocument | null;

  /** Conversion the document came from, used for export names and the original image. */
  source: { conversionId: string; filename: string } | null;

  /**
   * IDs of selected nodes, in the order they were selected. Invariant: every
   * ID exists in `document` and none is inside another selected group
   * (see `normalizeSelection`). Empty when nothing is selected.
   */
  selectedIds: string[];

  /**
   * Point editing of one path, or null when not editing points. `handle` is
   * the selected anchor or control point (target of Delete), if any. While
   * set, `selectedIds` is exactly `[nodeId]`.
   */
  pathEdit: { nodeId: string; handle: PathHandle | null } | null;

  /** Applied commands, oldest first. Undo reverts the last one. */
  past: HistoryEntry[];
  /** Undone commands, most recently undone last. Cleared by any new command. */
  future: HistoryEntry[];

  /**
   * Incremented on every document change (execute, undo, redo). Compared
   * with `exportedRevision` to know whether there are unexported edits.
   */
  revision: number;
  /** `revision` at the last export (0 = freshly loaded). */
  exportedRevision: number;

  /** Scale factor, clamped to MIN_ZOOM..MAX_ZOOM. */
  zoom: number;
  /** Screen position (px) of the document's top-left corner within the viewport. */
  pan: Point;
  /** Size of the canvas viewport in screen px, reported by the canvas. */
  viewport: { width: number; height: number };
  /**
   * Initial view still to apply after `load`, waiting for the first
   * non-empty viewport size; null once applied.
   */
  pendingView: "fit" | "actual" | null;

  tool: EditorTool;

  /** Shows the original raster under the vector with a split divider. */
  compare: boolean;
}

interface EditorActions {
  /**
   * Replaces the document and clears selection and history. The view starts
   * fitted to the viewport, or at 100% with `initialZoom: "actual"`; if the
   * canvas has not been measured yet, this is applied once it is.
   */
  load: (
    document: SVGDocument,
    source: EditorState["source"],
    options?: { initialZoom?: "fit" | "actual" },
  ) => void;

  /**
   * Applies a command and records it for undo. Clears the redo stack.
   *
   * With `mergeKey`, a command that follows another with the same key within
   * MERGE_WINDOW_MS is merged into that history entry (see `mergeCommands`),
   * so one gesture is one undo step. Ignored when no document is loaded.
   */
  execute: (command: EditorCommand, options?: { mergeKey?: string }) => void;

  /** Reverts the last command. Clears the selection if its node no longer exists. */
  undo: () => void;
  /** Re-applies the last undone command. */
  redo: () => void;

  /** Selects exactly one node, or clears the selection with null. Leaves point editing. */
  select: (id: string | null) => void;
  /** Replaces the selection (normalised). Leaves point editing. */
  setSelection: (ids: readonly string[]) => void;
  /** Adds the node to the selection, or removes it if already selected. */
  toggleSelection: (id: string) => void;
  /** Selects every visible, unlocked top-level node. */
  selectAll: () => void;

  /**
   * Deletes the selection as one undoable step. While editing points with
   * an anchor selected, deletes that anchor instead.
   */
  deleteSelection: () => void;
  /** Groups the selection; a no-op unless all selected nodes share a parent. */
  groupSelection: () => void;
  /** Ungroups every selected group; their children become selected. */
  ungroupSelection: () => void;
  /** Changes the stacking order of the selection within each parent. */
  arrangeSelection: (direction: ArrangeDirection) => void;

  /** Starts point editing for a path node and selects it. Ignores non-paths and locked nodes. */
  enterPathEdit: (nodeId: string) => void;
  /** Leaves point editing, keeping the path selected. */
  exitPathEdit: () => void;
  /** Selects an anchor or control point while editing points. */
  selectPathHandle: (handle: PathHandle | null) => void;

  /** Switches tool. Leaves point editing. */
  setTool: (tool: EditorTool) => void;

  /**
   * Sets the zoom, keeping the document point under `anchor` (viewport px)
   * fixed on screen. Defaults to the viewport centre. Clamps to MIN/MAX_ZOOM.
   */
  zoomTo: (zoom: number, anchor?: Point) => void;
  /** Multiplies the zoom by `factor`; see `zoomTo`. */
  zoomBy: (factor: number, anchor?: Point) => void;
  /** Moves the document on screen by the given screen px. */
  panBy: (dx: number, dy: number) => void;
  /** Scales the document to fit the viewport with padding, centred. */
  fitToScreen: () => void;
  /** Sets zoom to 1 (one screen px per document px), centred. */
  actualSize: () => void;

  /** Records the canvas size; applies a pending initial view once it is non-zero. */
  setViewport: (size: { width: number; height: number }) => void;

  setCompare: (compare: boolean) => void;

  /** Marks the current revision as exported, clearing the unsaved-edits flag. */
  markExported: () => void;

  /** Restores the initial state. Called when leaving the editor and in tests. */
  reset: () => void;
}

export type EditorStore = EditorState & EditorActions;

const initialState: EditorState = {
  document: null,
  source: null,
  selectedIds: [],
  pathEdit: null,
  past: [],
  future: [],
  revision: 0,
  exportedRevision: 0,
  zoom: 1,
  pan: { x: 0, y: 0 },
  viewport: { width: 0, height: 0 },
  pendingView: null,
  tool: "select",
  compare: false,
};

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Zoom and pan that centre the document at `zoom` in the viewport. */
function centred(state: EditorState, zoom: number): Pick<EditorState, "zoom" | "pan"> {
  const doc = state.document;
  if (!doc) return { zoom, pan: state.pan };
  return {
    zoom,
    pan: {
      x: (state.viewport.width - doc.width * zoom) / 2,
      y: (state.viewport.height - doc.height * zoom) / 2,
    },
  };
}

function fitZoom(state: EditorState): number {
  const doc = state.document;
  if (!doc) return state.zoom;
  const width = Math.max(1, state.viewport.width - FIT_PADDING * 2);
  const height = Math.max(1, state.viewport.height - FIT_PADDING * 2);
  return clampZoom(Math.min(width / doc.width, height / doc.height));
}

/** Selection and point editing that remain valid for `document`. */
function validated(
  document: SVGDocument,
  state: Pick<EditorState, "selectedIds" | "pathEdit">,
): Pick<EditorState, "selectedIds" | "pathEdit"> {
  const selectedIds = normalizeSelection(document.elements, state.selectedIds);
  const editing = state.pathEdit ? findNode(document.elements, state.pathEdit.nodeId) : null;
  const stillPath = editing?.type === "shape" && editing.tag === "path";
  return { selectedIds, pathEdit: stillPath ? state.pathEdit : null };
}

/** True when the node can be edited point by point. */
export function isEditablePath(node: SVGElementNode | null): boolean {
  return node?.type === "shape" && node.tag === "path" && !node.locked && Boolean(node.geometry.d);
}

export const useEditorStore = create<EditorStore>()(
  // devtools: exposes the store in Redux DevTools during development only.
  devtools(
    (set, get) => ({
      ...initialState,

      load: (document, source, options = {}) =>
        set(
          (state) => {
            const view = options.initialZoom ?? "fit";
            const next: EditorState = { ...initialState, viewport: state.viewport, document, source };
            const measured = state.viewport.width > 0 && state.viewport.height > 0;
            return measured
              ? { ...next, ...centred(next, view === "fit" ? fitZoom(next) : 1) }
              : { ...next, pendingView: view };
          },
          undefined,
          "editor/load",
        ),

      execute: (command, options = {}) =>
        set(
          (state) => {
            if (!state.document) return state;
            const document = applyCommand(state.document, command);
            if (document === state.document) return state; // no-op command

            const now = Date.now();
            const last = state.past.at(-1);
            const merged =
              options.mergeKey &&
              last?.mergeKey === options.mergeKey &&
              now - last.at <= MERGE_WINDOW_MS
                ? mergeCommands(last.command, command)
                : null;

            const past = merged
              ? [...state.past.slice(0, -1), { command: merged, mergeKey: options.mergeKey, at: now }]
              : [...state.past, { command, mergeKey: options.mergeKey, at: now }].slice(-HISTORY_LIMIT);

            return {
              document,
              past,
              future: [],
              revision: state.revision + 1,
              ...validated(document, state),
            };
          },
          undefined,
          `editor/execute/${command.type}`,
        ),

      undo: () =>
        set(
          (state) => {
            const entry = state.past.at(-1);
            if (!state.document || !entry) return state;
            const document = revertCommand(state.document, entry.command);
            return {
              document,
              past: state.past.slice(0, -1),
              // Entries moved to `future` can no longer merge with new edits.
              future: [...state.future, { command: entry.command, at: 0 }],
              revision: state.revision + 1,
              ...validated(document, state),
            };
          },
          undefined,
          "editor/undo",
        ),

      redo: () =>
        set(
          (state) => {
            const entry = state.future.at(-1);
            if (!state.document || !entry) return state;
            const document = applyCommand(state.document, entry.command);
            return {
              document,
              past: [...state.past, { command: entry.command, at: 0 }],
              future: state.future.slice(0, -1),
              revision: state.revision + 1,
              ...validated(document, state),
            };
          },
          undefined,
          "editor/redo",
        ),

      select: (id) =>
        set({ selectedIds: id ? [id] : [], pathEdit: null }, undefined, "editor/select"),

      setSelection: (ids) =>
        set(
          (state) => ({
            selectedIds: state.document ? normalizeSelection(state.document.elements, ids) : [],
            pathEdit: null,
          }),
          undefined,
          "editor/setSelection",
        ),

      toggleSelection: (id) =>
        set(
          (state) => {
            if (!state.document) return state;
            const ids = state.selectedIds.includes(id)
              ? state.selectedIds.filter((selected) => selected !== id)
              : [...state.selectedIds, id];
            return { selectedIds: normalizeSelection(state.document.elements, ids), pathEdit: null };
          },
          undefined,
          "editor/toggleSelection",
        ),

      selectAll: () => {
        const { document, setSelection } = get();
        if (document) setSelection(selectableTopLevelIds(document));
      },

      deleteSelection: () => {
        const { document, selectedIds, pathEdit, execute } = get();
        if (!document) return;

        if (pathEdit?.handle?.kind === "anchor") {
          const node = findNode(document.elements, pathEdit.nodeId);
          if (node?.type !== "shape" || !node.geometry.d) return;
          const segments = deleteAnchor(parsePathData(node.geometry.d), pathEdit.handle.segment);
          if (!segments) return; // a path keeps at least two points
          execute({
            type: "updatePath",
            nodeId: node.id,
            from: node.geometry.d,
            to: serializePathData(segments),
          });
          set({ pathEdit: { nodeId: node.id, handle: null } }, undefined, "editor/deleteAnchor");
          return;
        }

        const command = createDeleteManyCommand(document, selectedIds);
        if (command) execute(command);
      },

      groupSelection: () => {
        const { document, selectedIds, execute } = get();
        if (!document || selectedIds.length === 0) return;
        const groupId = createNodeId();
        const command = createGroupCommand(document, selectedIds, groupId);
        if (!command) return;
        execute(command);
        set({ selectedIds: [groupId], pathEdit: null }, undefined, "editor/groupSelection");
      },

      ungroupSelection: () => {
        const { document, selectedIds, execute } = get();
        if (!document) return;
        const childIds = selectedIds.flatMap((id) => {
          const node = findNode(document.elements, id);
          return node?.type === "group" ? node.children.map((child) => child.id) : [];
        });
        const command = createUngroupCommand(document, selectedIds);
        if (!command) return;
        execute(command);
        get().setSelection(childIds);
      },

      arrangeSelection: (direction) => {
        const { document, selectedIds, execute } = get();
        if (!document) return;
        const command = createArrangeCommand(document, selectedIds, direction);
        if (command) execute(command);
      },

      enterPathEdit: (nodeId) =>
        set(
          (state) => {
            const node = state.document ? findNode(state.document.elements, nodeId) : null;
            if (!isEditablePath(node)) return state;
            return { selectedIds: [nodeId], pathEdit: { nodeId, handle: null }, tool: "select" };
          },
          undefined,
          "editor/enterPathEdit",
        ),

      exitPathEdit: () => set({ pathEdit: null }, undefined, "editor/exitPathEdit"),

      selectPathHandle: (handle) =>
        set(
          (state) => (state.pathEdit ? { pathEdit: { ...state.pathEdit, handle } } : state),
          undefined,
          "editor/selectPathHandle",
        ),

      setTool: (tool) => set({ tool, pathEdit: null }, undefined, "editor/setTool"),

      zoomTo: (zoom, anchor) =>
        set(
          (state) => {
            const next = clampZoom(zoom);
            const point = anchor ?? { x: state.viewport.width / 2, y: state.viewport.height / 2 };
            const ratio = next / state.zoom;
            return {
              zoom: next,
              pan: {
                x: point.x - (point.x - state.pan.x) * ratio,
                y: point.y - (point.y - state.pan.y) * ratio,
              },
            };
          },
          undefined,
          "editor/zoomTo",
        ),

      zoomBy: (factor, anchor) => get().zoomTo(get().zoom * factor, anchor),

      panBy: (dx, dy) =>
        set(
          (state) => ({ pan: { x: state.pan.x + dx, y: state.pan.y + dy } }),
          undefined,
          "editor/panBy",
        ),

      fitToScreen: () =>
        set((state) => centred(state, fitZoom(state)), undefined, "editor/fitToScreen"),

      actualSize: () => set((state) => centred(state, 1), undefined, "editor/actualSize"),

      setViewport: (viewport) =>
        set(
          (state) => {
            const next = { ...state, viewport };
            if (state.pendingView && viewport.width > 0 && viewport.height > 0 && state.document) {
              const zoom = state.pendingView === "fit" ? fitZoom(next) : 1;
              return { viewport, pendingView: null, ...centred(next, zoom) };
            }
            return { viewport };
          },
          undefined,
          "editor/setViewport",
        ),

      setCompare: (compare) => set({ compare }, undefined, "editor/setCompare"),

      markExported: () =>
        set((state) => ({ exportedRevision: state.revision }), undefined, "editor/markExported"),

      reset: () => set(initialState, undefined, "editor/reset"),
    }),
    { name: "EditorStore", enabled: process.env.NODE_ENV === "development" },
  ),
);

/* ----------------------------------------------------------------------------
 * Selectors. Components must subscribe through these, not the whole store.
 * ------------------------------------------------------------------------- */

export const selectDocument = (state: EditorStore) => state.document;
/** Stable array identity until the selection changes. */
export const selectSelectedIds = (state: EditorStore) => state.selectedIds;
export const selectPathEdit = (state: EditorStore) => state.pathEdit;
export const selectSelectionCount = (state: EditorStore) => state.selectedIds.length;
export const selectZoom = (state: EditorStore) => state.zoom;
export const selectPan = (state: EditorStore) => state.pan;
export const selectTool = (state: EditorStore) => state.tool;
export const selectCompare = (state: EditorStore) => state.compare;
export const selectCanUndo = (state: EditorStore) => state.past.length > 0;
export const selectCanRedo = (state: EditorStore) => state.future.length > 0;
export const selectIsDirty = (state: EditorStore) => state.revision !== state.exportedRevision;

/**
 * The selected node when exactly one is selected, otherwise null. Stable
 * identity until that node changes.
 */
export const selectSingleSelectedNode = (state: EditorStore) =>
  state.document && state.selectedIds.length === 1
    ? findNode(state.document.elements, state.selectedIds[0])
    : null;
