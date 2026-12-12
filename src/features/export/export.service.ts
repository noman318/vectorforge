/** Triggers a browser download of SVG markup. */
export function downloadSvg(markup: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** `photo.png` → `photo-edited.svg`. */
export function editedFilename(originalFilename: string): string {
  const dot = originalFilename.lastIndexOf(".");
  const base = (dot > 0 ? originalFilename.slice(0, dot) : originalFilename) || "vectorforge";
  return `${base}-edited.svg`;
}
