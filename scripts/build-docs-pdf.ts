/**
 * Renders docs/overview/technical-overview.md (with the screenshots from
 * docs/screenshots/) into docs/VectorForge-Technical-Overview.pdf.
 *
 *   npm run docs:pdf          capture fresh screenshots, then build the PDF
 *   npm run docs:pdf:build    build the PDF from the existing screenshots
 *
 * Colours come from the theme tokens in src/app/globals.css, so the document
 * matches the app. The print stylesheet below is for this PDF only; the app
 * itself is styled exclusively with Tailwind.
 */
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { Marked, type Tokens } from "marked";

const ROOT = process.cwd();
const SOURCE = path.join(ROOT, "docs/overview/technical-overview.md");
const OUTPUT = path.join(ROOT, "docs/VectorForge-Technical-Overview.pdf");

/** `--color-vf-*` and `--radius-vf-*` declarations from the Tailwind theme. */
async function themeTokens(): Promise<Map<string, string>> {
  const css = await readFile(path.join(ROOT, "src/app/globals.css"), "utf8");
  const tokens = new Map<string, string>();
  for (const [, name, value] of css.matchAll(/--((?:color|radius)-vf-[\w-]+):\s*([^;]+);/g)) {
    tokens.set(name, value.trim());
  }
  return tokens;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
}

interface Heading {
  depth: number;
  text: string;
  id: string;
}

/** Converts the Markdown, inlining screenshots as data URIs and collecting headings for the contents page. */
async function renderMarkdown(markdown: string): Promise<{ html: string; headings: Heading[] }> {
  const headings: Heading[] = [];
  const images = new Map<string, string>();

  // Load every referenced image up front (the renderer is synchronous).
  for (const [, src] of markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const file = path.resolve(path.dirname(SOURCE), src);
    const data = await readFile(file).catch(() => {
      throw new Error(`Missing image ${src} (run npm run docs:screenshots)`);
    });
    images.set(src, `data:image/png;base64,${data.toString("base64")}`);
  }

  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const html = this.parser.parseInline(tokens);
        const id = slug(html);
        if (depth <= 2) headings.push({ depth, text: html.replace(/<[^>]+>/g, ""), id });
        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
      image({ href, text }: Tokens.Image) {
        const wide = !href.includes("mobile-");
        return `<figure class="${wide ? "wide" : "narrow"}"><img src="${images.get(href)}" alt="${escapeHtml(text)}"><figcaption>${escapeHtml(text)}</figcaption></figure>`;
      },
    },
  });

  return { html: await marked.parse(markdown), headings };
}

function contents(headings: Heading[]): string {
  const items = headings
    .map((h) => `<li class="toc-${h.depth}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`)
    .join("\n");
  return `<nav class="toc"><h1 class="toc-title">Contents</h1><ol>${items}</ol></nav>`;
}

function gitRevision(): string {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

async function main() {
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8")) as { version: string };
  const markdown = await readFile(SOURCE, "utf8");
  const { html, headings } = await renderMarkdown(markdown);
  const tokens = await themeTokens();
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const document = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>VectorForge — Technical Overview</title>
<style>
:root {
  ${[...tokens].map(([name, value]) => `--${name}: ${value};`).join("\n  ")}
  --font-sans: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  --font-mono: "Cascadia Mono", Consolas, "SFMono-Regular", monospace;
}
@page { size: A4; margin: 18mm 16mm 20mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 10pt/1.55 var(--font-sans); color: var(--color-vf-text); }
.cover { break-after: page; }
.cover > div:nth-child(2) { margin: 70mm 0 90mm; }
.cover .brand { font-size: 11pt; font-weight: 600; color: var(--color-vf-accent); letter-spacing: 0.02em; }
.cover h1 { font-size: 30pt; line-height: 1.15; margin: 0 0 6mm; border: 0; padding: 0; }
.cover p { font-size: 12pt; color: var(--color-vf-text-secondary); margin: 0; max-width: 130mm; }
.cover dl { display: grid; grid-template-columns: 30mm 1fr; gap: 1.5mm 4mm; font-size: 9pt; color: var(--color-vf-text-secondary); }
.cover dd { margin: 0; font-family: var(--font-mono); color: var(--color-vf-text); }
.toc { break-after: page; }
.toc ol { list-style: none; padding: 0; margin: 0; }
.toc li { padding: 1mm 0; border-bottom: 1px solid var(--color-vf-border); }
.toc .toc-1 { font-weight: 600; margin-top: 3mm; }
.toc .toc-2 { padding-left: 6mm; font-size: 9pt; color: var(--color-vf-text-secondary); }
.toc a { color: inherit; text-decoration: none; }
h1 { font-size: 18pt; margin: 0 0 5mm; padding-bottom: 2mm; border-bottom: 2px solid var(--color-vf-accent); break-before: page; break-after: avoid; }
.toc-title, .cover h1 { break-before: auto; }
h2 { font-size: 13pt; margin: 7mm 0 2.5mm; break-after: avoid; }
h3 { font-size: 10.5pt; margin: 5mm 0 2mm; break-after: avoid; }
p, ul, ol { margin: 0 0 3mm; }
li { margin: 0.6mm 0; }
a { color: var(--color-vf-accent); }
code { font: 8.5pt var(--font-mono); background: var(--color-vf-surface-muted); border-radius: 3px; padding: 0.2mm 1mm; }
pre { background: var(--color-vf-surface-muted); border: 1px solid var(--color-vf-border); border-radius: var(--radius-vf-sm); padding: 3mm; overflow: hidden; white-space: pre-wrap; break-inside: avoid; }
pre code { background: none; padding: 0; }
table { width: 100%; border-collapse: collapse; margin: 0 0 4mm; font-size: 8.5pt; }
th, td { text-align: left; vertical-align: top; padding: 1.4mm 2mm; border-bottom: 1px solid var(--color-vf-border); }
th { background: var(--color-vf-surface-muted); font-weight: 600; }
tr { break-inside: avoid; }
blockquote { margin: 0 0 3mm; padding: 2mm 4mm; border-left: 3px solid var(--color-vf-accent); background: var(--color-vf-accent-soft); }
blockquote p { margin: 0; }
figure { margin: 3mm 0 5mm; break-inside: avoid; text-align: center; }
figure img { border: 1px solid var(--color-vf-border); border-radius: var(--radius-vf-sm); }
figure.wide img { width: 100%; }
figure.narrow { display: inline-block; width: 40mm; margin: 2mm 1.5mm; vertical-align: top; }
figure.narrow img { width: 100%; }
figcaption { font-size: 8.5pt; color: var(--color-vf-text-secondary); margin-top: 1.5mm; }
.diagram { margin: 3mm 0 5mm; break-inside: avoid; }
.diagram svg { width: 100%; height: auto; font-family: var(--font-sans); }
</style>
</head>
<body>
<section class="cover">
  <div class="brand">VectorForge</div>
  <div>
    <h1 id="cover">Technical Overview</h1>
    <p>What the product does, how it is built, and why each technical decision was made — with screenshots of the current interface.</p>
  </div>
  <dl>
    <dt>Version</dt><dd>${escapeHtml(pkg.version)}</dd>
    <dt>Revision</dt><dd>${escapeHtml(gitRevision())}</dd>
    <dt>Generated</dt><dd>${escapeHtml(date)}</dd>
    <dt>Source</dt><dd>docs/overview/technical-overview.md</dd>
  </dl>
</section>
${contents(headings)}
${html}
</body>
</html>`;

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(document, { waitUntil: "load" });
    await page.pdf({
      path: OUTPUT,
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      outline: true,
      tagged: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      // Header and footer templates are rendered separately and cannot use
      // the page's CSS variables, so the token value is inlined.
      footerTemplate: `<div style="width:100%;font:8px 'Segoe UI',Arial,sans-serif;color:${tokens.get("color-vf-text-tertiary")};padding:0 16mm;display:flex;justify-content:space-between"><span>VectorForge — Technical Overview</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    });
  } finally {
    await browser.close();
  }
  console.log(`Wrote ${path.relative(ROOT, OUTPUT)}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
