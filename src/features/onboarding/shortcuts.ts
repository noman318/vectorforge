/** Keyboard shortcuts listed in the shortcuts dialog (?). Keep in sync with `use-editor-shortcuts.ts`. */
export interface ShortcutGroup {
  title: string;
  /** Shown under the title, e.g. where the shortcuts work. */
  note?: string;
  items: readonly { keys: readonly string[]; action: string }[];
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: "Anywhere",
    items: [
      { keys: ["?"], action: "Show keyboard shortcuts" },
      { keys: ["Esc"], action: "Close a menu, dialog or tour" },
    ],
  },
  {
    title: "Editor — tools",
    note: "Ignored while typing in a field.",
    items: [
      { keys: ["V"], action: "Select" },
      { keys: ["H"], action: "Hand (or hold Space)" },
      { keys: ["R"], action: "Rectangle" },
      { keys: ["E"], action: "Ellipse" },
      { keys: ["L"], action: "Line" },
      { keys: ["Shift", "drag"], action: "Square, circle or 45° line" },
    ],
  },
  {
    title: "Editor — selection",
    items: [
      { keys: ["Ctrl/⌘", "A"], action: "Select all" },
      { keys: ["Shift", "click"], action: "Add to or remove from selection" },
      { keys: ["Arrows"], action: "Nudge 1 unit (Shift: 10)" },
      { keys: ["Delete"], action: "Delete selection or selected point" },
      { keys: ["Enter"], action: "Edit points of the selected path" },
      { keys: ["Esc"], action: "Leave point editing, tool, then selection" },
      { keys: ["Ctrl/⌘", "G"], action: "Group" },
      { keys: ["Ctrl/⌘", "Shift", "G"], action: "Ungroup" },
      { keys: ["Ctrl/⌘", "]"], action: "Bring forward (Shift: to front)" },
      { keys: ["Ctrl/⌘", "["], action: "Send backward (Shift: to back)" },
    ],
  },
  {
    title: "Editor — history, view and export",
    items: [
      { keys: ["Ctrl/⌘", "Z"], action: "Undo" },
      { keys: ["Ctrl/⌘", "Shift", "Z"], action: "Redo (also Ctrl/⌘ Y)" },
      { keys: ["+", "−"], action: "Zoom in / out" },
      { keys: ["Ctrl/⌘", "scroll"], action: "Zoom at the pointer" },
      { keys: ["Shift", "1"], action: "Fit to screen" },
      { keys: ["Shift", "0"], action: "Actual size" },
      { keys: ["Ctrl/⌘", "E"], action: "Export in the default format" },
    ],
  },
];
