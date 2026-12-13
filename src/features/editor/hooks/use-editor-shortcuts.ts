"use client";

import { useEffect } from "react";
import { createMoveCommand } from "@/features/editor/document/operations";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { useOnboardingStore } from "@/features/onboarding/store/onboarding.store";

const ZOOM_STEP = 1.25;

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** Runs the shortcut for `event`, returning true if one matched. */
function handleShortcut(event: KeyboardEvent): boolean {
  const store = useEditorStore.getState();
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  if (mod) {
    // Bracket keys are matched by code: Shift changes `key` to { and }.
    if (event.code === "BracketRight") store.arrangeSelection(event.shiftKey ? "front" : "forward");
    else if (event.code === "BracketLeft") store.arrangeSelection(event.shiftKey ? "back" : "backward");
    else if (key === "z" && event.shiftKey) store.redo();
    else if (key === "z") store.undo();
    else if (key === "y") store.redo();
    else if (key === "a") store.selectAll();
    else if (key === "g" && event.shiftKey) store.ungroupSelection();
    else if (key === "g") store.groupSelection();
    else if (key === "=" || key === "+") store.zoomBy(ZOOM_STEP);
    else if (key === "-") store.zoomBy(1 / ZOOM_STEP);
    else return false;
    return true;
  }
  if (event.altKey) return false;

  // Shift+digit reports "!" / ")" on many layouts, so match the key code.
  if (event.shiftKey && event.code === "Digit1") {
    store.fitToScreen();
    return true;
  }
  if (event.shiftKey && event.code === "Digit0") {
    store.actualSize();
    return true;
  }

  const step = event.shiftKey ? 10 : 1;
  const nudges: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const nudge = nudges[event.key];
  if (nudge) {
    if (!store.document || store.selectedIds.length === 0) return false;
    const command = createMoveCommand(store.document, store.selectedIds, nudge[0], nudge[1]);
    // Holding an arrow key becomes a single undo step.
    if (command) store.execute(command, { mergeKey: `nudge:${store.selectedIds.join(",")}` });
    return true;
  }

  switch (event.key) {
    case "Delete":
    case "Backspace":
      store.deleteSelection();
      return true;
    case "Escape":
      // Leave point editing first, then the drawing tool, then the selection.
      if (store.pathEdit) store.exitPathEdit();
      else if (store.tool !== "select" && store.tool !== "hand") store.setTool("select");
      else store.select(null);
      return true;
    case "Enter":
      if (store.selectedIds.length !== 1) return false;
      store.enterPathEdit(store.selectedIds[0]);
      return true;
    case "+":
    case "=":
      store.zoomBy(ZOOM_STEP);
      return true;
    case "-":
      store.zoomBy(1 / ZOOM_STEP);
      return true;
  }

  const tools: Record<string, Parameters<typeof store.setTool>[0]> = {
    v: "select",
    h: "hand",
    r: "rect",
    e: "ellipse",
    l: "line",
  };
  const tool = tools[key];
  if (!tool) return false;
  store.setTool(tool);
  return true;
}

/**
 * Editor keyboard shortcuts. Ignored while typing in a field.
 *
 *   Ctrl/⌘ Z, Ctrl/⌘ Shift Z, Ctrl/⌘ Y   undo / redo
 *   Ctrl/⌘ A                             select all
 *   Ctrl/⌘ G, Ctrl/⌘ Shift G             group / ungroup
 *   Ctrl/⌘ ] / [ (+ Shift)               forward / backward (to front / back)
 *   Delete, Backspace                    delete selection (or selected point)
 *   Enter                                edit points of the selected path
 *   Esc                                  leave point editing / tool / selection
 *   Arrows (Shift ×10)                   nudge selection by 1 unit
 *   V, H, R, E, L                        select, hand, rectangle, ellipse, line
 *   + / −, Ctrl/⌘ = / −                  zoom in / out
 *   Shift 1, Shift 0                     fit / actual size
 *
 * Ctrl/⌘ E (export) is handled by `EditorToolbar`, which owns the export
 * progress and error state.
 */
export function useEditorShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      // Keys belong to the tour or shortcuts dialog while they are open.
      const onboarding = useOnboardingStore.getState();
      if (onboarding.activeTour || onboarding.shortcutsOpen) return;
      if (handleShortcut(event)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
