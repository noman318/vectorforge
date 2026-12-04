import { expect, test } from "@playwright/test";

test("home page links to the workspace", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Open workspace" }).click();
  await expect(page).toHaveURL(/\/convert$/);
  await expect(page.getByRole("heading", { name: "Convert" })).toBeVisible();
});

test("workspace sidebar navigates between sections", async ({ page }) => {
  await page.goto("/convert");
  const nav = page.getByRole("navigation", { name: "Workspace" });

  await nav.getByRole("link", { name: "History" }).click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(nav.getByRole("link", { name: "History" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});
