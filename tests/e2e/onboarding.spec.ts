import { expect, test, type Page } from "@playwright/test";

const STORAGE_KEY = "vf-onboarding";

/** Forgets every seen tour, as for a brand-new user, and reloads. */
async function asNewUser(page: Page) {
  await page.goto("/convert");
  await page.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
}

async function seenTours(page: Page): Promise<Record<string, string>> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw).state?.seen ?? {}) : {};
  }, STORAGE_KEY);
}

test("a new user gets the workspace tour and can finish it", async ({ page }) => {
  await asNewUser(page);

  await expect(page.getByRole("heading", { name: "Welcome to VectorForge" })).toBeVisible();
  for (const title of ["Your workspace", "Add files", "Import from Figma", "Need a hand?"]) {
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await page.getByRole("button", { name: "Finish tour" }).click();
  await expect(page.getByRole("heading", { name: "Need a hand?" })).toBeHidden();

  expect(await seenTours(page)).toMatchObject({ workspace: "completed" });
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { name: "Welcome to VectorForge" })).toBeHidden();
});

test("skipping a tour is remembered", async ({ page }) => {
  await asNewUser(page);

  await expect(page.getByRole("heading", { name: "Welcome to VectorForge" })).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Your workspace" })).toBeHidden();

  expect(await seenTours(page)).toMatchObject({ workspace: "skipped" });
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { name: "Welcome to VectorForge" })).toBeHidden();
});

test("tours can be replayed from Help", async ({ page }) => {
  await page.goto("/convert");
  await page.getByRole("button", { name: "Help" }).click();
  await page.getByRole("menuitem", { name: "Getting started" }).click();

  await expect(page.getByRole("heading", { name: "Welcome to VectorForge" })).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to VectorForge" })).toBeHidden();
});

test("? opens the keyboard shortcuts", async ({ page }) => {
  await page.goto("/history");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  // Retry until the page has hydrated and the ? handler is attached.
  await expect(async () => {
    await page.keyboard.press("?");
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(dialog.getByText("Export in the default format")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Help" }).click();
  await page.getByRole("menuitem", { name: /Keyboard shortcuts/ }).click();
  await expect(dialog).toBeVisible();
});
