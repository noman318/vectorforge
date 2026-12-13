import type { TourDefinition, TourId } from "@/features/onboarding/onboarding.types";

/**
 * Tour copy. Every step says what a control does and how to use it, with
 * shortcuts in brackets. Targets are `data-tour` attributes on the real
 * controls; steps whose target is not on screen are skipped automatically.
 */
export const TOURS: Record<TourId, TourDefinition> = {
  workspace: {
    id: "workspace",
    label: "Getting started",
    steps: [
      {
        target: null,
        placement: "center",
        mobile: true,
        title: "Welcome to VectorForge",
        content:
          "Turn images into editable SVG vectors, import existing vector files, and refine the result in the editor. This tour takes under a minute; replay it any time from Help.",
      },
      {
        target: "nav",
        placement: "right",
        mobile: true,
        title: "Your workspace",
        content:
          "Convert is where you upload and convert files. History lists everything you've converted for 7 days. Settings holds your defaults and the Figma connection.",
      },
      {
        target: "dropzone",
        mobile: true,
        title: "Add files",
        content:
          "Drag files here or use Choose files. PNG, JPEG, WebP and BMP are traced into vectors; SVG, PDF, EPS and AI files are imported as vectors directly. Up to 10 files at a time, 25 MB each.",
      },
      {
        target: "figma-import",
        title: "Import from Figma",
        content:
          "Paste a link to a Figma file or frame to import it as SVG. Connect your Figma account in Settings first.",
      },
      {
        target: "help",
        placement: "right",
        mobile: true,
        title: "Need a hand?",
        content: "Replay any tour for the current page or see every keyboard shortcut (?) from Help.",
      },
    ],
  },

  convert: {
    id: "convert",
    label: "Converting files",
    steps: [
      {
        target: "uploads",
        mobile: true,
        title: "Track every file",
        content:
          "Each file shows its upload progress, then its conversion status. Imported vector documents start converting on their own.",
      },
      {
        target: "conversion-modes",
        placement: "top",
        mobile: true,
        title: "Choose a mode",
        content:
          "Logo for flat artwork, Colour for general images, Illustration for detailed art, Monochrome and Sketch for black-and-white, Photograph for an artistic approximation.",
      },
      {
        target: "advanced-settings",
        placement: "top",
        title: "Fine-tune the result",
        content:
          "Adjust colours, detail, smoothing, simplification and noise reduction, or remove the background. Only settings that apply to the chosen mode are shown; Reset to preset undoes your changes.",
      },
      {
        target: "convert-button",
        placement: "top",
        mobile: true,
        title: "Convert",
        content:
          "Starts converting every uploaded image with the selected mode. Two files convert at once; the rest wait in the queue and you can cancel any of them.",
      },
    ],
  },

  results: {
    id: "results",
    label: "Using your results",
    steps: [
      {
        target: "row-actions",
        placement: "left",
        mobile: true,
        title: "Use the result",
        content:
          "Edit opens the SVG editor, the arrow opens the SVG in a new tab, and SVG downloads it. Retry reruns a failed conversion; the ✕ removes a file from this list (it stays in History).",
      },
      {
        target: "nav-history",
        placement: "right",
        mobile: true,
        title: "Find it later",
        content:
          "Every conversion stays in History for 7 days, where you can edit, export or delete it.",
      },
    ],
  },

  editor: {
    id: "editor",
    label: "Editor tour",
    steps: [
      {
        target: "editor-canvas",
        placement: "center",
        title: "Your canvas",
        content:
          "Click an object to select it, Shift-click to add more, or drag across empty space to select an area. Drag to move. Scroll to pan, Ctrl/⌘ + scroll to zoom, hold Space to drag the view.",
      },
      {
        target: "editor-tools",
        title: "Tools",
        content:
          "Select (V) and Hand (H) move around; Rectangle (R), Ellipse (E) and Line (L) draw new shapes. Hold Shift for squares, circles and 45° lines.",
      },
      {
        target: "editor-history",
        title: "Undo anything",
        content: "Every change can be undone (Ctrl/⌘ + Z) and redone (Ctrl/⌘ + Shift + Z).",
      },
      {
        target: "editor-zoom",
        title: "Zoom",
        content:
          "Zoom in and out, click the percentage for actual size (Shift + 0), or fit the drawing to the screen (Shift + 1).",
      },
      {
        target: "editor-compare",
        title: "Before and after",
        content:
          "Shows the original image under the vector with a divider you can drag or move with the arrow keys. Not available for PDF, EPS and AI originals.",
      },
      {
        target: "editor-layers",
        placement: "right",
        title: "Layers",
        content:
          "Every shape in paint order, top first. Click to select, Ctrl/Shift-click for several, double-click to rename. The lock stops a layer being selected on the canvas; the eye hides it.",
      },
      {
        target: "editor-properties",
        placement: "left",
        title: "Properties",
        content:
          "Change fill, stroke and stroke width for everything selected. Arrange changes stacking order, Group/Ungroup (Ctrl/⌘ + G) combines objects, Delete removes them.",
      },
      {
        target: null,
        placement: "center",
        title: "Edit points",
        content:
          "Double-click a path (or select it and press Enter) to drag its points and curve handles. Select a point and press Delete to remove it; press Esc when you're done.",
      },
      {
        target: "editor-export",
        placement: "bottom",
        title: "Export",
        content:
          "Exports in your default format (Ctrl/⌘ + E); the arrow offers SVG, minified SVG and PNG. Edits are not saved to the server, so export before leaving — you'll be warned if you forget.",
      },
      {
        target: null,
        placement: "center",
        title: "You're ready",
        content: "Press ? at any time to see every keyboard shortcut.",
      },
    ],
  },

  history: {
    id: "history",
    label: "History tour",
    steps: [
      {
        target: "history-filters",
        mobile: true,
        title: "Find conversions",
        content: "Filter by status: completed, failed, cancelled, or files that were never converted.",
      },
      {
        target: "history-row",
        mobile: true,
        title: "Conversion details",
        content:
          "Shows the original file, mode, output size, any warnings, and when it will be deleted automatically.",
      },
      {
        target: "history-row-actions",
        placement: "left",
        mobile: true,
        title: "Act on a conversion",
        content:
          "Edit opens it in the editor, the download menu exports SVG, minified SVG or PNG, and the bin deletes it after you confirm.",
      },
    ],
  },

  settings: {
    id: "settings",
    label: "Settings tour",
    steps: [
      {
        target: "settings-conversion",
        mobile: true,
        title: "Your defaults",
        content: "Choose the mode Convert starts with and whether advanced settings open automatically.",
      },
      {
        target: "settings-editor",
        mobile: true,
        title: "Editor preferences",
        content:
          "Open documents fitted to the screen or at actual size, and show or hide the transparency checkerboard.",
      },
      {
        target: "settings-export",
        mobile: true,
        title: "Export defaults",
        content: "Set the format used by the editor's Export button and Ctrl/⌘ + E, and the PNG size.",
      },
      {
        target: "settings-figma",
        mobile: true,
        title: "Connect Figma",
        content:
          "Paste a Figma personal access token to import frames by link. It's stored encrypted and you can disconnect at any time.",
      },
    ],
  },
};

/** Tours offered in the Help menu for a route. */
export function toursForPath(pathname: string): TourId[] {
  if (pathname.startsWith("/editor/")) return ["editor"];
  if (pathname.startsWith("/history")) return ["history"];
  if (pathname.startsWith("/settings")) return ["settings"];
  if (pathname.startsWith("/convert")) return ["workspace", "convert", "results"];
  return [];
}
