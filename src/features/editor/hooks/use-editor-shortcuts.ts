"use client";

import { useEffect } from "react";
import { useEditorStore } from "@/features/editor/store/editor.store";

const ZOOM_STEP = 1.25;

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** Runs the shortcut for `event`, returning true if one matched. */
function handleShortcut(event: KeyboardEvent, onExport: () => void): boolean {
  const store = useEditorStore.getState();
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  if (mod) {
    if (key === "z" && event.shiftKey) store.redo();
    else if (key === "z") store.undo();
    else if (key === "y") store.redo();
    else if (key === "e") onExport();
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
    if (!store.selectedId) return false;
    store.execute(
      { type: "move", nodeId: store.selectedId, dx: nudge[0], dy: nudge[1] },
      // Holding an arrow key becomes a single undo step.
      { mergeKey: `nudge:${store.selectedId}` },
    );
    return true;
  }

  switch (event.key) {
    case "Delete":
    case "Backspace":
      store.deleteSelection();
      return true;
    case "Escape":
      store.select(null);
      return true;
    case "+":
    case "=":
      store.zoomBy(ZOOM_STEP);
      return true;
    case "-":
      store.zoomBy(1 / ZOOM_STEP);
      return true;
  }

  if (key === "v") store.setTool("select");
  else if (key === "h") store.setTool("hand");
  else return false;
  return true;
}

/**
 * Editor keyboard shortcuts. Ignored while typing in a field.
 *
 *   Ctrl/⌘ Z, Ctrl/⌘ Shift Z, Ctrl/⌘ Y   undo / redo
 *   Delete, Backspace                    delete selection
 *   Esc                                  clear selection
 *   Arrows (Shift ×10)                   nudge selection by 1 unit
 *   V, H                                 select / hand tool (hold Space to pan)
 *   + / −, Ctrl/⌘ = / −                  zoom in / out
 *   Shift 1, Shift 0                     fit / actual size
 *   Ctrl/⌘ E                             export SVG
 */
export function useEditorShortcuts(onExport: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (handleShortcut(event, onExport)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onExport]);
}
