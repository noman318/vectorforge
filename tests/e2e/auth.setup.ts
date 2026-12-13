import { expect, test as setup } from "@playwright/test";
import { AUTH_STATE } from "../../playwright.config";
import { TOUR_IDS } from "../../src/features/onboarding/onboarding.types";

/** Creates a fresh account through the real sign-up form and saves its session. */
setup("sign up a test user", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.test`);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("button", { name: "Create account" }).click();
  // Generous: the dev server compiles /convert on first visit.
  await expect(page).toHaveURL(/\/convert$/, { timeout: 30_000 });
  // Mark every guided tour as seen so tours don't cover the controls other
  // tests use. onboarding.spec.ts clears this to test first-run behaviour.
  await page.evaluate((ids) => {
    const seen = Object.fromEntries(ids.map((id) => [id, "completed"]));
    localStorage.setItem("vf-onboarding", JSON.stringify({ state: { seen }, version: 1 }));
  }, [...TOUR_IDS]);
  await page.context().storageState({ path: AUTH_STATE });
});
