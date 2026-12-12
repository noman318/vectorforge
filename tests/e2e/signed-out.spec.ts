import { expect, test } from "@playwright/test";

test("workspace pages redirect to sign-in", async ({ page }) => {
  await page.goto("/history");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fhistory$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("API rejects unauthenticated requests", async ({ request }) => {
  const response = await request.get("/api/v1/conversions/000000000000000000000000");
  expect(response.status()).toBe(401);
});

test("wrong credentials show an error", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`nobody-${Date.now()}@example.test`);
  await page.getByLabel("Password").fill("not the right password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
});
