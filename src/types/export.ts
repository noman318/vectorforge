/** Export formats offered by `POST /api/v1/exports` and the export menus. */
export const EXPORT_FORMATS = ["svg", "svg-min", "png"] as const;

export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const EXPORT_FORMAT_LABELS: Record<ExportFormat, string> = {
  svg: "SVG",
  "svg-min": "Minified SVG",
  png: "PNG",
};
