import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import sharp from "sharp";

const ART = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="250">
  <rect width="400" height="250" fill="#f4f1ea"/>
  <circle cx="120" cy="125" r="80" fill="#236b5b"/>
  <path d="M230 200 L300 50 L370 200 Z" fill="#b42318"/>
</svg>`;

test("upload, convert, edit, export and delete", async ({ page }) => {
  test.setTimeout(90_000);
  const name = `flow-${Date.now()}.png`;

  // Upload and convert
  await page.goto("/convert");
  await page.getByTestId("upload-input").setInputFiles({
    name,
    mimeType: "image/png",
    buffer: await sharp(Buffer.from(ART)).png().toBuffer(),
  });
  await page.getByRole("radio", { name: /Logo/ }).check();
  await page.getByRole("button", { name: "Convert 1 file" }).click();
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row.getByText("Converted")).toBeVisible({ timeout: 60_000 });

  // Edit: recolour the triangle and export
  await row.getByRole("link", { name: "Edit" }).click();
  // The dev server may still be compiling the editor on first visit.
  await expect(page.getByRole("heading", { name: "Layers" })).toBeVisible({ timeout: 20_000 });
  const triangle = page.locator('svg [data-node-id][fill="#b42318" i]').first();
  const box = await triangle.boundingBox();
  if (!box) throw new Error("triangle not rendered");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.75);
  const fill = page.getByLabel("Fill", { exact: true });
  await fill.fill("#2563a6");
  await fill.press("Enter");

  await page.getByRole("button", { name: "More export formats" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: /^SVG/ }).click(),
  ]);
  const svg = readFileSync(await download.path(), "utf8");
  expect(svg).toContain("#2563a6");
  expect(svg).not.toContain("<image");

  // History lists it; delete with confirmation
  await page.goto("/history");
  const historyRow = page.getByRole("listitem").filter({ hasText: name });
  await expect(historyRow.getByText("Completed")).toBeVisible();
  await historyRow.getByRole("button", { name: `Delete ${name}` }).click();
  await historyRow.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(historyRow).toHaveCount(0);
});
