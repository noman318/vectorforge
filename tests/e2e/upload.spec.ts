import { expect, test } from "@playwright/test";
import sharp from "sharp";

async function pngFixture(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 35, g: 107, b: 91 } },
  })
    .png()
    .toBuffer();
}

test.describe("upload", () => {
  test("uploads an image, shows its dimensions and removes it", async ({ page, request }) => {
    await page.goto("/convert");

    const uploadResponse = page.waitForResponse("**/api/v1/uploads");
    await page.getByTestId("upload-input").setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: await pngFixture(64, 48),
    });

    const response = await uploadResponse;
    expect(response.status()).toBe(201);
    const { conversion } = (await response.json()) as { conversion: { id: string } };

    const row = page.getByRole("listitem").filter({ hasText: "logo.png" });
    await expect(row.getByText("Uploaded")).toBeVisible();
    await expect(row.getByText("64 × 48 px")).toBeVisible();

    const stored = await request.get(`/api/v1/conversions/${conversion.id}`);
    expect(stored.status()).toBe(200);

    await row.getByRole("button", { name: "Remove logo.png" }).click();
    await expect(row).toHaveCount(0);

    const removed = await request.get(`/api/v1/conversions/${conversion.id}`);
    expect(removed.status()).toBe(404);
  });

  test("rejects unsupported files on the client", async ({ page }) => {
    await page.goto("/convert");
    await page.getByTestId("upload-input").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello"),
    });

    await expect(page.getByText(/Unsupported file type/)).toBeVisible();
  });

  test("rejects a disguised file on the server", async ({ page }) => {
    await page.goto("/convert");
    const uploadResponse = page.waitForResponse("**/api/v1/uploads");
    await page.getByTestId("upload-input").setInputFiles({
      name: "fake.png",
      mimeType: "image/png",
      buffer: Buffer.from("this is not an image"),
    });

    expect((await uploadResponse).status()).toBe(415);
    await expect(page.getByText(/Unsupported file type/)).toBeVisible();
  });
});
