import { expect, test as setup } from "@playwright/test";
import { AUTH_STATE } from "../../playwright.config";

/** Creates a fresh account through the real sign-up form and saves its session. */
setup("sign up a test user", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.test`);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/convert$/);
  await page.context().storageState({ path: AUTH_STATE });
});
