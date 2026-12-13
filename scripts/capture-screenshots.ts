/**
 * Captures every documented screen into docs/screenshots/ for the technical
 * overview PDF (`npm run docs:pdf`). Screenshots are never taken by hand, so
 * they can be regenerated after any UI change.
 *
 * Needs the app and a conversion worker running:
 *   npm run dev            (or npm run build && npm start)
 *   npm run worker
 *   npm run docs:screenshots
 *
 * It signs up a throwaway demo account, converts generated fixture images
 * and deletes those conversions again at the end. The account itself is left
 * behind (`docs-demo-<timestamp>@example.test`).
 *
 * BASE_URL overrides the app origin (default http://localhost:3000).
 */
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const OUT_DIR = path.resolve("docs/screenshots");
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const PASSWORD = "docs demo password 2026";

/* ----------------------------------------------------------------------------
 * Fixtures, rendered from SVG with Sharp so no binary files live in the repo.
 * ------------------------------------------------------------------------- */

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500">
  <rect width="800" height="500" fill="#f4f1ea"/>
  <circle cx="230" cy="250" r="150" fill="#236b5b"/>
  <path d="M450 400 L600 100 L750 400 Z" fill="#b42318"/>
  <rect x="300" y="380" width="200" height="40" rx="8" fill="#171a1d"/>
</svg>`;

const ILLUSTRATION_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6c28b"/><stop offset="1" stop-color="#e9edf0"/>
    </linearGradient>
  </defs>
  <rect width="900" height="600" fill="url(#sky)"/>
  <circle cx="680" cy="170" r="70" fill="#f3a712"/>
  <path d="M0 420 L180 250 L330 380 L500 200 L700 400 L900 300 L900 600 L0 600 Z" fill="#2f5d50"/>
  <path d="M0 500 L250 380 L480 480 L700 420 L900 500 L900 600 L0 600 Z" fill="#1b3a33"/>
  <path d="M120 600 L160 470 L200 600 Z" fill="#0f241f"/>
  <path d="M560 600 L610 440 L660 600 Z" fill="#0f241f"/>
</svg>`;

const DOCUMENT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
  <rect width="400" height="300" fill="#ffffff"/>
  <g fill="none" stroke="#2563a6" stroke-width="6" stroke-linecap="round">
    <path d="M60 220 C 120 60, 200 60, 240 160 S 330 260, 350 80"/>
  </g>
  <circle cx="60" cy="220" r="14" fill="#236b5b"/>
  <circle cx="350" cy="80" r="14" fill="#b42318"/>
</svg>`;

async function png(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/* ----------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

const captured: string[] = [];

async function shot(page: Page, name: string, options: { fullPage?: boolean } = {}) {
  // Let transitions, spotlights and lazy images settle.
  await page.waitForTimeout(400);
  // Hide the Next.js dev-mode indicator when capturing from `npm run dev`.
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), fullPage: options.fullPage });
  captured.push(name);
  console.log(`  ${name}.png`);
}

/** The tour step card (headings elsewhere on the page may share a title). */
const tourCard = (page: Page) => page.locator("[data-tour-tooltip]");

async function tourHeading(page: Page, title: string) {
  await tourCard(page).getByRole("heading", { name: title }).waitFor({ timeout: 15_000 });
}

/** Advances the running tour until the step titled `title` is shown. */
async function nextUntil(page: Page, title: string) {
  for (let i = 0; i < 12; i++) {
    if (await tourCard(page).getByRole("heading", { name: title }).isVisible()) return;
    await tourCard(page).getByRole("button", { name: "Next step" }).click();
    // Wait for the card to move to the next target before checking again.
    await page.waitForTimeout(500);
  }
  throw new Error(`Tour step "${title}" not reached`);
}

async function skipTour(page: Page) {
  await tourCard(page).getByRole("button", { name: "Close tour" }).click();
  await tourCard(page).waitFor({ state: "hidden" });
  // The tour may have scrolled to its last target.
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function signUp(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/sign-up`);
  await page.getByLabel("Name").fill("Docs Demo");
  await page.getByLabel("Email").fill(`docs-demo-${Date.now()}@example.test`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/convert$/, { timeout: 60_000 });
  return page;
}

async function waitForCompleted(page: Page, count: number) {
  await page.waitForFunction(
    (n) => document.querySelectorAll('[data-tour="row-actions"] a[download]').length >= n,
    count,
    { timeout: 120_000 },
  );
}

/* ----------------------------------------------------------------------------
 * Screens
 * ------------------------------------------------------------------------- */

async function captureSignedOut(browser: Browser) {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  await page.goto(BASE_URL);
  await shot(page, "landing");
  await page.goto(`${BASE_URL}/sign-up`);
  await shot(page, "sign-up");
  await page.goto(`${BASE_URL}/sign-in`);
  await page.getByLabel("Email").fill("someone@example.test");
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("alert").filter({ hasText: /./ }).waitFor();
  await shot(page, "sign-in-error");
  await context.close();
}

async function captureDesktop(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await signUp(context);

  // First run: the getting-started tour opens by itself.
  await tourHeading(page, "Welcome to VectorForge");
  await shot(page, "tour-welcome");
  await nextUntil(page, "Add files");
  await shot(page, "tour-add-files");
  await skipTour(page);
  await shot(page, "convert-empty");

  // Empty History before anything is converted.
  await page.getByRole("link", { name: "History", exact: true }).click();
  await page.getByRole("heading", { name: "No conversions yet" }).waitFor();
  await shot(page, "history-empty");
  await page.getByRole("link", { name: "Convert", exact: true }).click();

  // Upload: two images and an SVG document, plus a rejected file.
  await page.getByTestId("upload-input").setInputFiles([
    { name: "logo.png", mimeType: "image/png", buffer: await png(LOGO_SVG) },
    { name: "landscape.png", mimeType: "image/png", buffer: await png(ILLUSTRATION_SVG) },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") },
  ]);
  await tourHeading(page, "Track every file");
  await nextUntil(page, "Choose a mode");
  await shot(page, "tour-modes");
  await skipTour(page);

  await page.getByRole("button", { name: "Advanced settings" }).click();
  await page.getByText("Illustration", { exact: true }).click();
  await shot(page, "convert-settings", { fullPage: true });

  await page.getByRole("button", { name: /^Convert \d files?$/ }).click();
  await shot(page, "convert-processing");
  // A user may run two jobs at once, so import the SVG once both are done.
  await waitForCompleted(page, 2);
  await page.getByTestId("upload-input").setInputFiles({
    name: "curve.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(DOCUMENT_SVG),
  });
  await waitForCompleted(page, 3);
  await tourHeading(page, "Use the result");
  await shot(page, "tour-results");
  await skipTour(page);
  await shot(page, "convert-completed");

  await page.getByRole("button", { name: "Import from Figma" }).click();
  await shot(page, "convert-figma");

  // Help menu and shortcuts.
  await page.getByRole("button", { name: "Help" }).click();
  await shot(page, "help-menu");
  await page.keyboard.press("Escape");
  await page.keyboard.press("?");
  await page.getByRole("dialog", { name: "Keyboard shortcuts" }).waitFor();
  await shot(page, "shortcuts");
  await page.keyboard.press("Escape");

  // Editor, opened on the illustration.
  await page.locator("li", { hasText: "landscape.png" }).getByRole("link", { name: "Edit" }).click();
  await tourHeading(page, "Your canvas");
  await shot(page, "tour-editor-canvas");
  await nextUntil(page, "Layers");
  await shot(page, "tour-editor-layers");
  await nextUntil(page, "Properties");
  await shot(page, "tour-editor-properties");
  await skipTour(page);
  await shot(page, "editor");

  const layers = page.locator('aside[aria-label="Layers"] li');
  await layers.nth(1).click();
  await layers.nth(2).click({ modifiers: ["Shift"] });
  await shot(page, "editor-selection");

  await layers.nth(5).click();
  await page.keyboard.press("Enter");
  // Drop the keyboard focus ring from the layer row.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await shot(page, "editor-points");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Compare with original" }).click();
  await shot(page, "editor-compare");
  await page.getByRole("button", { name: "Compare with original" }).click();

  await page.getByRole("button", { name: "More export formats" }).click();
  await shot(page, "editor-export");
  await page.keyboard.press("Escape");

  // History.
  await page.goto(`${BASE_URL}/history`);
  await tourHeading(page, "Find conversions");
  await nextUntil(page, "Act on a conversion");
  await shot(page, "tour-history");
  await skipTour(page);
  await shot(page, "history");
  await page.getByRole("button", { name: "Delete logo.png" }).click();
  await shot(page, "history-delete");
  await page.getByRole("button", { name: "Keep" }).click();

  // Settings.
  await page.goto(`${BASE_URL}/settings`);
  await tourHeading(page, "Your defaults");
  await shot(page, "tour-settings");
  await skipTour(page);
  await shot(page, "settings", { fullPage: true });

  await page.close();
  return context;
}

async function captureMobile(browser: Browser, desktop: BrowserContext) {
  // Same account, but a fresh browser profile so the mobile tour appears.
  const { cookies } = await desktop.storageState();
  const context = await browser.newContext({
    viewport: MOBILE,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  await context.addCookies(cookies);
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/convert`);
  await tourHeading(page, "Welcome to VectorForge");
  await nextUntil(page, "Add files");
  await shot(page, "mobile-tour");
  await skipTour(page);

  await page.getByTestId("upload-input").setInputFiles({
    name: "logo-mobile.png",
    mimeType: "image/png",
    buffer: await png(LOGO_SVG),
  });
  await tourHeading(page, "Track every file");
  await skipTour(page);
  await page.getByRole("button", { name: "Convert 1 file" }).click();
  await waitForCompleted(page, 1);
  await tourHeading(page, "Use the result");
  await skipTour(page);
  await shot(page, "mobile-convert");

  await page.getByRole("link", { name: "Edit" }).first().click();
  await page.locator('[data-tour="editor-canvas"]').waitFor();
  await page.waitForTimeout(800);
  await shot(page, "mobile-editor");

  await page.goto(`${BASE_URL}/history`);
  await tourHeading(page, "Find conversions");
  await skipTour(page);
  await shot(page, "mobile-history");
  await context.close();
}

/** Deletes the demo conversions so storage does not grow with every run. */
async function cleanUp(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/history`);
  const deleted = await page.evaluate(async () => {
    const ids = new Set<string>();
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="/editor/"]')) {
      ids.add(decodeURIComponent(link.pathname.split("/").pop() ?? ""));
    }
    let count = 0;
    for (const id of ids) {
      const response = await fetch(`/api/v1/conversions/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (response.ok) count++;
    }
    return count;
  });
  console.log(`Deleted ${deleted} demo conversions.`);
}

async function main() {
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  try {
    console.log(`Capturing ${BASE_URL} into ${path.relative(process.cwd(), OUT_DIR)}/`);
    await captureSignedOut(browser);
    const desktop = await captureDesktop(browser);
    await captureMobile(browser, desktop);
    await cleanUp(desktop);
    await desktop.close();
    console.log(`Done: ${captured.length} screenshots.`);
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
