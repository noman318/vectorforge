# Product overview

VectorForge converts raster images into editable SVG vector graphics, imports existing vector documents, and lets users refine the result in a browser-based vector editor. The goal is real vector geometry — paths and shapes — never a bitmap wrapped in an SVG file.

## What it does

- **Raster conversion.** PNG, JPEG, WebP and BMP images are traced into SVG paths in one of six modes.
- **Vector import.** SVG, PDF, EPS and PDF-compatible Illustrator (AI) files are imported as vectors, and Figma frames are imported through the Figma REST API.
- **Editing.** Select, move, recolour, restroke, group, reorder, lock, hide, rename and delete objects; draw rectangles, ellipses and lines; edit path points; compare against the original; undo and redo everything.
- **Export.** SVG, minified SVG and PNG.
- **History.** Every conversion is kept for 7 days, private to the account that created it.

## Conversion modes

| Mode | Use it for | Engine |
| ---- | ---------- | ------ |
| Logo | Flat colours and crisp edges | VTracer (colour) |
| Colour | General multi-colour tracing | VTracer (colour) |
| Illustration | Detailed artwork with many colours | VTracer (colour) |
| Monochrome | Black-and-white tracing | VTracer (binary) |
| Sketch | Line art and drawings | VTracer (binary) |
| Photograph | Artistic approximation, not pixel-exact | VTracer (colour) |

Each mode has a tuned preset. Advanced settings expose colour count or threshold, detail, smoothing, path simplification, noise reduction and background removal — only the settings that apply to the selected mode are shown.

## Supported formats

| Format | Handling | Notes |
| ------ | -------- | ----- |
| PNG, JPEG, WebP, BMP | Traced | Re-encoded on upload; BMP decoded by an in-house decoder |
| SVG | Native import | Sanitised at upload and again after import |
| PDF | Inkscape | First page only; text converted to paths |
| EPS | Ghostscript → Inkscape | Ghostscript runs with `-dSAFER` |
| AI | Inkscape | Only PDF-compatible Illustrator files; legacy PostScript AI is rejected with guidance |
| Figma | Figma REST API | Cloud files and frames by link; local `.fig` files are rejected |

Embedded raster images inside documents are removed and reported as warnings; a document containing only raster content fails with an explanation. GIF, TIFF, AVIF, HEIC, PSD, Sketch, CDR and DXF are not supported.

## Limits

All limits live in `src/lib/config/limits.ts` and are shared by client- and server-side validation. They are initial development limits, not product guarantees.

| Limit | Value |
| ----- | ----- |
| File size | 25 MB (SVG 10 MB) |
| Files per batch | 10 |
| Image dimensions | 10,000 × 10,000 px |
| Jobs queued or running per user | 2 |
| Processing timeout | 120 s, 3 attempts for transient errors |
| Tracing budget | 4 MP (photographs 2 MP); larger images are downscaled and the SVG scaled back |
| Retention | 7 days |
| PNG export | Longest edge 4,096 px |
| API rate limits (per user, per hour) | 120 uploads, 120 conversions, 240 exports, 30 Figma imports |
| Sign-in / sign-up | 5 per minute / 10 per hour per client |

# User guide

This section walks through every screen. The descriptions match the guided-tour copy shown in the app, so the documentation and the in-app help stay consistent.

## Signing in

![Landing page](../screenshots/landing.png)

Everything except the landing page requires an account. Sign-up asks for a name, email and password; sign-in errors are shown inline and repeated failures are throttled.

![Sign-in with an error](../screenshots/sign-in-error.png)

## Guided tours and help

The first time a page or a group of controls appears, a short tour explains it. Every step points at the real control and says what it does and how to use it, with shortcuts in brackets.

![The first step of the getting-started tour](../screenshots/tour-welcome.png)

- **Next / Back** (or the Right / Left arrow keys) move between steps.
- **Skip tour**, the ✕ button or **Esc** ends the tour; it is not shown again.
- **Help** in the sidebar replays the tours for the current page and opens the keyboard shortcuts. **Settings → Show tours again** brings every tour back.
- Steps whose control is not on screen are left out, and on phones only the short, phone-friendly steps run.

![Help menu](../screenshots/help-menu.png)

Press **?** anywhere in the workspace to see every keyboard shortcut.

![Keyboard shortcuts](../screenshots/shortcuts.png)

## Convert

![Convert before any files are added](../screenshots/convert-empty.png)

**Add files.** Drag files onto the drop zone or use **Choose files**. Raster images are traced; SVG, PDF, EPS and AI files are imported directly and start converting on their own. Files are checked in the browser for fast feedback and again on the server, which is authoritative — the server reads the real format from the file's bytes, never its name.

![Tour step pointing at the drop zone](../screenshots/tour-add-files.png)

**Choose a mode.** Uploaded images wait for a mode. Pick the one that matches the artwork; switching modes resets the advanced settings to that mode's preset.

![Tour step explaining the modes](../screenshots/tour-modes.png)

**Fine-tune.** **Advanced settings** shows the controls for the selected mode with their current values; **Reset to preset** undoes changes. Unsupported files (here a text file) are rejected with a clear message.

![Advanced settings and a rejected file](../screenshots/convert-settings.png)

**Convert.** **Convert N files** queues every waiting image. Status is reported honestly — Queued, Converting, Optimizing — with an indeterminate indicator, because the tracer does not report real progress. Queued or running conversions can be cancelled.

![Conversions in progress](../screenshots/convert-processing.png)

**Use the result.** **Edit** opens the editor, the arrow opens the SVG in a new tab, **SVG** downloads it, **Retry** reruns a failed conversion, and ✕ removes the row from this list (the conversion stays in History).

![Tour step explaining the row actions](../screenshots/tour-results.png)

![Completed conversions](../screenshots/convert-completed.png)

**Import from Figma.** Paste a link to a Figma file (imports up to 10 frames from its first page) or a single frame. The Figma account is connected in Settings.

![Import from Figma](../screenshots/convert-figma.png)

## Editor

The editor is a desktop-first vector editor built on an explicit document model. Edits stay in the browser until exported; leaving with unexported edits triggers a browser warning.

![The editor](../screenshots/editor.png)

- **Canvas.** Click to select, Shift-click to add, drag across empty space to marquee-select, drag to move. Scroll to pan, Ctrl/⌘ + scroll to zoom at the pointer, hold Space (or use the Hand tool) to drag the view.
- **Tools.** Select (V), Hand (H), Rectangle (R), Ellipse (E), Line (L). Shift constrains to squares, circles and 45° lines.
- **Undo / redo.** Every change is a command; continuous edits such as colour-picker drags or held arrow keys merge into one step.
- **Zoom.** Zoom in and out, actual size (Shift + 0), fit to screen (Shift + 1).

![Tour step introducing the canvas](../screenshots/tour-editor-canvas.png)

**Layers.** Every shape in paint order, top first. Click to select, Ctrl/Shift-click for several, double-click to rename. The lock stops a layer being selected on the canvas; the eye hides it.

![Tour step explaining the layers panel](../screenshots/tour-editor-layers.png)

**Properties.** Fill, stroke and stroke width for everything selected (differing values show as "Mixed"), arrange (forward, backward, to front, to back), group and ungroup (Ctrl/⌘ + G), delete.

![Tour step explaining the properties panel](../screenshots/tour-editor-properties.png)

![Two objects selected](../screenshots/editor-selection.png)

**Edit points.** Double-click a path, or select it and press Enter, to drag its anchor points and curve handles. Select a point and press Delete to remove it; Esc leaves point editing.

![Point editing](../screenshots/editor-points.png)

**Before and after.** Shows the original under the vector with a divider that can be dragged or moved with the arrow keys. Not available for PDF, EPS and AI originals, which browsers cannot display.

![Before/after comparison](../screenshots/editor-compare.png)

**Export.** The main button exports in the default format (Ctrl/⌘ + E); the arrow offers SVG, minified SVG and PNG.

![Export menu](../screenshots/editor-export.png)

## History

![History with no conversions](../screenshots/history-empty.png)

History lists every conversion, newest first, 20 per page, with status filters, thumbnails, the original file's details, the mode, the output size, warnings, the creation time and when the conversion will be deleted.

![Tour step explaining the row actions](../screenshots/tour-history.png)

![History](../screenshots/history.png)

Deleting asks for confirmation inline. Queued or running conversions must be cancelled before they can be deleted.

![Delete confirmation](../screenshots/history-delete.png)

## Settings

Defaults for new conversions (mode, whether advanced settings open), the editor (initial zoom, transparency checkerboard), export (default format, PNG scale), the Figma connection and the guided tours. Preferences save automatically and are stored in the browser.

![Settings tour](../screenshots/tour-settings.png)

![Settings](../screenshots/settings.png)

## Phones and tablets

Desktop is the primary editing environment. Tablets get conversion, preview and core editing; phones get upload, conversion status, preview and export. Rows wrap their actions onto a second line, the editor shows the canvas with fit, compare and export only, and the tours show only their phone-friendly steps.

<!-- Consecutive lines form one paragraph, so the phone screenshots sit side by side. -->
![Tour on a phone](../screenshots/mobile-tour.png)
![Convert on a phone](../screenshots/mobile-convert.png)
![Editor on a phone](../screenshots/mobile-editor.png)
![History on a phone](../screenshots/mobile-history.png)

# Architecture

VectorForge is one Next.js repository with two runtime processes: the **web app** (pages, route handlers, Server Actions) and one or more **conversion workers**. They share MongoDB for records, Redis for the job queue and rate limits, and private storage for files. CPU-heavy work never runs inside an HTTP request.

<div class="diagram">
<svg viewBox="0 0 720 330" xmlns="http://www.w3.org/2000/svg">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--color-vf-text-secondary)"/></marker></defs>
<g font-size="12" fill="var(--color-vf-text)">
<rect x="10" y="20" width="130" height="60" rx="8" fill="var(--color-vf-surface-muted)" stroke="var(--color-vf-border-strong)"/>
<text x="75" y="46" text-anchor="middle" font-weight="600">Browser</text>
<text x="75" y="64" text-anchor="middle" font-size="10" fill="var(--color-vf-text-secondary)">React, Zustand</text>
<rect x="200" y="20" width="200" height="60" rx="8" fill="var(--color-vf-accent-soft)" stroke="var(--color-vf-accent)"/>
<text x="300" y="46" text-anchor="middle" font-weight="600">Next.js web app</text>
<text x="300" y="64" text-anchor="middle" font-size="10" fill="var(--color-vf-text-secondary)">Route handlers · Server Actions · auth</text>
<rect x="470" y="20" width="230" height="60" rx="8" fill="var(--color-vf-surface-muted)" stroke="var(--color-vf-border-strong)"/>
<text x="585" y="46" text-anchor="middle" font-weight="600">Private storage</text>
<text x="585" y="64" text-anchor="middle" font-size="10" fill="var(--color-vf-text-secondary)">Local disk (dev) or S3-compatible</text>
<rect x="200" y="135" width="200" height="60" rx="8" fill="var(--color-vf-surface-muted)" stroke="var(--color-vf-border-strong)"/>
<text x="300" y="161" text-anchor="middle" font-weight="600">MongoDB</text>
<text x="300" y="179" text-anchor="middle" font-size="10" fill="var(--color-vf-text-secondary)">users, conversions, assets, Figma</text>
<rect x="10" y="135" width="130" height="60" rx="8" fill="var(--color-vf-surface-muted)" stroke="var(--color-vf-border-strong)"/>
<text x="75" y="161" text-anchor="middle" font-weight="600">Redis</text>
<text x="75" y="179" text-anchor="middle" font-size="10" fill="var(--color-vf-text-secondary)">BullMQ queues · rate limits</text>
<rect x="200" y="250" width="500" height="64" rx="8" fill="var(--color-vf-accent-soft)" stroke="var(--color-vf-accent)"/>
<text x="450" y="274" text-anchor="middle" font-weight="600">Conversion worker(s)</text>
<text x="450" y="292" text-anchor="middle" font-size="10" fill="var(--color-vf-text-secondary)">Sharp preprocess → VTracer (child process) / SVG import / Inkscape + Ghostscript → sanitise → SVGO</text>
<g stroke="var(--color-vf-text-secondary)" stroke-width="1.5" fill="none" marker-end="url(#arrow)">
<path d="M140 50 H198"/>
<path d="M400 50 H468"/>
<path d="M300 80 V133"/>
<path d="M215 80 L128 133"/>
<path d="M75 195 V282 H198"/>
<path d="M400 270 Q 520 200 585 82"/>
<path d="M330 250 V197"/>
</g>
<g font-size="10" fill="var(--color-vf-text-secondary)">
<text x="146" y="42">HTTPS</text>
<text x="408" y="42">original file</text>
<text x="306" y="110">record, status</text>
<text x="178" y="118">enqueue</text>
<text x="82" y="232">job</text>
<text x="500" y="200">read original, write SVG</text>
<text x="336" y="230">status updates</text>
</g>
</g>
</svg>
</div>

## Processing flow

1. The browser uploads one file per request to `POST /api/v1/uploads`, with real progress reporting.
2. The route handler checks the session and rate limit, detects the format from the file signature, validates size and dimensions, re-encodes rasters (or sanitises SVG) and stores the file privately under a server-generated key.
3. A `Conversion` record is created with status `UPLOADED`. Documents are queued immediately; raster images wait for the user to choose options.
4. `POST /api/v1/conversions` validates the options with Zod, enforces the two-jobs-per-user limit, stores the engine and options, issues a new job ID and adds the job to BullMQ.
5. A worker picks up the job in a private temporary workspace, runs the selected engine, then validates, sanitises and optimises the SVG.
6. The output is stored, the record moves through `PROCESSING → OPTIMIZING → COMPLETED` (or `FAILED` / `CANCELLED`), and the workspace is deleted.
7. The browser polls the conversion's status every 1.5 seconds while it is active.

## Job lifecycle

`UPLOADED → QUEUED → PROCESSING → OPTIMIZING → COMPLETED`, with `FAILED` and `CANCELLED` as terminal alternatives. Progress is never faked.

- **Ownership of a run.** Every time a conversion is queued it receives a fresh job ID. All worker writes are conditional on that ID and an active status, so a stale, cancelled or re-queued job can never overwrite newer state.
- **Retries.** Transient errors are retried up to 3 attempts with exponential backoff (5 s first delay). Permanent failures — no engine, missing input, invalid output, timeout — fail immediately with an error code.
- **Timeouts.** 120 seconds, enforced with an `AbortSignal` and a race; the tracer runs in a child process that is killed.
- **Cancellation.** The record is marked `CANCELLED` first; waiting jobs are removed from Redis and running jobs notice within one second and discard their output.
- **Crashes.** Stalled jobs are retried once, then marked failed.
- **Queues.** `conversions` (raster tracing and SVG import) and `documents` (PDF, EPS, AI). Only workers that detect Inkscape at startup consume `documents`, so a host worker without Inkscape never takes a job it cannot run.

## Conversion pipeline

- **Preprocessing (Sharp).** Decode (BMP through `bmp-decoder.ts`), apply EXIF orientation, downscale to the tracing budget, median denoise. Colour modes optionally remove the background by flood-filling from the image border, then quantise to exactly the requested number of colours. Monochrome modes flatten onto white and threshold.
- **Tracing (VTracer).** `@neplex/vectorizer` runs in a child process with options mapped from the mode and settings (`vtracer.config.ts`).
- **Document import.** SVG passes straight to post-processing with `<style>` rules inlined first. PDF, EPS and AI go through Inkscape (first page, text to paths, isolated preferences), with Ghostscript converting EPS to PDF first.
- **Post-processing (`finalize-svg.ts`).** Validate → allowlist sanitiser → SVGO `preset-default` multipass → set `viewBox` and the output dimensions. Results without any drawable vector content fail with `INVALID_OUTPUT`.

## Editor

The editor parses the SVG into a document model of groups, shapes (`path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`) and read-only raw nodes for anything else. Every change is a plain-data command with pure apply and revert functions — move, change fill, change stroke, visibility, lock, rename, delete, update path, structure (group, ungroup, reorder, add) and batch — so undo and redo are deterministic. Pointer interactions update the DOM directly while dragging and commit one command on release, so the store is not written on every mouse move.

## Code layout

| Folder | Contents |
| ------ | -------- |
| `src/app` | Routes, layouts, route handlers (`/api/v1`), Server Actions, error boundaries |
| `src/features` | Feature UI, hooks and feature stores: upload, conversion, editor, export, history, settings, figma, auth, onboarding |
| `src/server` | Server-only code (`import "server-only"`): database, storage, validation, conversion engines, queues, auth, rate limits, integrations |
| `src/workers` | Worker entry point only |
| `src/store` | Global Zustand stores (workspace layout, preferences) |
| `src/lib`, `src/types` | Configuration, validation schemas and domain types shared by client and server |
| `scripts` | Cleanup, bucket creation, screenshot capture and this document's build |

# Technical decisions

Each decision lists the choice, the alternatives considered and the reasoning.

## Stack

| Decision | Alternatives | Reasoning |
| -------- | ------------ | --------- |
| **Next.js 16 App Router** as the only server, with route handlers and Server Actions | Separate Express API, Vite SPA | One repository and one deployable web app; Server Components keep data reads on the server. Cache Components and partial prefetching are enabled, so request data is read inside `<Suspense>`. |
| **Tailwind CSS only**, theme tokens in `globals.css` | CSS Modules, styled-components, Ant Design theming | One styling system; tokens keep colours consistent. Ant Design is allowed where necessary but no component needed it, so it is not installed. |
| **Zustand** for client state | Redux Toolkit, Jotai, React Context | Small API, selectors avoid re-renders, works outside React (keyboard handlers read the store directly). One store per domain with required documentation comments. Server data stays on the server. |
| **MongoDB + Mongoose** | PostgreSQL | Required by the specification. Binaries are never stored in the database — only metadata and storage keys. |
| **BullMQ on Redis** | In-process queue, cron polling | Retries, backoff, stalled-job recovery and multiple workers out of the box; Redis also backs the rate limiter. |
| **Zod** at every untrusted boundary | Hand-written checks | One schema per input gives runtime validation and TypeScript types together. |

## Conversion

| Decision | Alternatives | Reasoning |
| -------- | ------------ | --------- |
| **VTracer via `@neplex/vectorizer` 0.1.0** | WASM build, spawning the VTracer CLI | Native speed with prebuilt binaries verified on Windows x64 and Linux x64 (glibc and musl). |
| **Tracing in a killable child process** | Calling the binding in the worker thread | The binding ignores its abort signal mid-trace, so a cancelled or timed-out job would keep a CPU busy. Killing a child process is reliable. |
| **Potrace not used** | Potrace for monochrome, as the specification suggests | Potrace is GPL-2.0, which needs a licensing review before commercial distribution. VTracer's binary mode covers monochrome and sketch until that review happens. |
| **Own preprocessing** (quantise, threshold, background removal) | Relying on VTracer settings alone | Gives an exact colour count, predictable monochrome output and background removal that VTracer cannot do itself. |
| **Downscale to a pixel budget and scale back with `viewBox`** | Rejecting large images | Keeps trace time and SVG size bounded while preserving the output dimensions. |
| **In-house BMP decoder** | A BMP npm package | Sharp's prebuilt libvips cannot decode BMP; the decoder is small, bounded and covered by unit tests. |
| **Inkscape + Ghostscript in a separate worker image and queue** | Inkscape on every worker, a JS PDF library | Inkscape handles PDF/EPS/AI faithfully; isolating it keeps the main worker small and lets the document worker run with stricter limits. Ghostscript converts EPS first because Inkscape 1.2's EPS importer needs a display. |
| **SVGO `preset-default`, multipass** | No optimisation | Smaller files without visible change; a custom plugin runs the sanitiser inside the same pass. |

## Security

| Decision | Alternatives | Reasoning |
| -------- | ------------ | --------- |
| **Re-encode raster uploads** from decoded pixels | Store the original bytes | Drops EXIF/GPS, ICC profiles, comments and appended polyglot payloads, so a stored "image" cannot also be a script or archive. BMP is stored as PNG. |
| **Allowlist SVG sanitiser** (elements, attributes, CSS properties); DTD entities rejected | Blocklist, sanitising only in the browser | An allowlist fails closed for anything new. It runs at upload, after import and before export rendering, and was checked against a 35-case attack corpus. |
| **DOMPurify in the editor** as a second pass | Trusting the server output | Defence in depth for markup rendered into the page. |
| **Better Auth**, email and password, httpOnly cookie sessions | NextAuth/Auth.js, a hosted identity provider | Works with the MongoDB adapter, includes rate limiting and can add OAuth providers later. |
| **Owner-scoped queries**; another user's ID behaves like a missing one (404) | Checking ownership after loading | Ownership is part of every query, so a forgotten check cannot leak data, and IDs cannot be probed. |
| **Figma personal access tokens encrypted with AES-256-GCM**, user ID as additional data | OAuth app, plaintext tokens | Personal tokens need no app registration; encryption at rest protects them if the database leaks, and binding to the user ID stops a token being moved between accounts. OAuth can replace this without changing the import pipeline. |
| **Figma download allowlist** | Fetching any URL Figma returns | Prevents server-side request forgery through crafted image URLs; responses are size-capped. |
| **CSP header without nonces** | Nonce-based CSP | Nonces force every page to render dynamically, which would disable Cache Components' static shells. Inline scripts are therefore allowed; other directives remain strict. |

## Storage and operations

| Decision | Alternatives | Reasoning |
| -------- | ------------ | --------- |
| **`StorageProvider` interface**: local disk for development, S3-compatible for production | Local disk only | Production needs private object storage; S3-compatible works with AWS S3, Cloudflare R2, MinIO and SeaweedFS. Keys are server-generated (`<area>/<uuid>.<ext>`), ruling out path traversal. |
| **SeaweedFS for local S3 testing** | MinIO | MinIO's container images were no longer pullable; SeaweedFS provides a compatible S3 API. |
| **Hardened containers**: non-root, read-only root filesystem, all capabilities dropped, `no-new-privileges` | Default Docker settings | The worker parses untrusted files with native tools; containment limits the damage of a parser exploit. |
| **Retention of 7 days** with a cleanup job | Keeping files indefinitely | Limits storage cost and the amount of user data held. |

## Onboarding and documentation

| Decision | Alternatives | Reasoning |
| -------- | ------------ | --------- |
| **react-joyride 3** with a custom Tailwind tooltip | @reactour/tour, driver.js, Shepherd.js | MIT-licensed, React 19 support and a custom tooltip component, so no library CSS. Shepherd.js was rejected because it is AGPL-3.0. Joyride is loaded only when a tour starts. |
| **Stable `data-tour` targets**; steps without a visible target are dropped | Targeting classes or text | Tours survive styling and copy changes and never float over nothing. |
| **Tour progress in a persisted Zustand store** | Storing it on the user record now | Small per-browser preference, consistent with other settings; moving it to the account is planned. |
| **Generated screenshots and PDF** | Hand-made screenshots and a word-processor document | The document can be rebuilt after any UI change with one command. |

# Security

## Threat model

| Threat | Mitigation |
| ------ | ---------- |
| Malicious uploads (scripts in SVG, polyglot images, decompression bombs) | Signature-based format detection; size and dimension limits checked before decoding; raster re-encoding; allowlist SVG sanitiser with DTD entity rejection; SVG results served with a sandboxing CSP and `nosniff` |
| Parser exploits in native tools | Inkscape and Ghostscript run only in the hardened document worker, Ghostscript with `-dSAFER`, each job in a private temporary workspace with a timeout |
| Access to other users' data | Session required on every API route, page data read and Server Action; owner-scoped queries; foreign IDs return 404 |
| Account attacks | Sign-in limited to 5 attempts per minute and sign-up to 10 per hour per client; passwords hashed by Better Auth; httpOnly cookies, secure in production |
| Resource abuse | Two queued or running jobs per user; per-user hourly rate limits (429 with `Retry-After`); tracing budget and timeouts |
| Server-side request forgery via Figma | Only Figma image hosts are fetched; downloads are size-capped |
| Leaked database | Figma tokens encrypted with AES-256-GCM; no file contents in MongoDB |
| Clickjacking, content sniffing, cross-origin leaks | CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS in production, no `X-Powered-By` |

The rate limiter fails open if Redis is unreachable, so an outage degrades protection rather than availability; the job limit is enforced in MongoDB and keeps working.

## Known gaps before launch

- Figma import was verified against a mock of the Figma REST API, not the live API.
- Email verification and password reset need an email provider and are not enabled.
- PNG export renders inside the web request (bounded at 4,096 px) rather than in a worker.
- The worker should run without outbound network access except to MongoDB, Redis and storage.
- Conversions created before accounts existed have no owner; they are reachable only by the cleanup job, which removes them when they expire.

# Data and API

## Collections

| Collection | Contents |
| ---------- | -------- |
| `user`, `session`, `account`, `verification`, `rateLimit` | Managed by Better Auth |
| `conversions` | Owner, original file metadata, engine, options, status, job ID and timestamps, output metadata, processing time, warnings, error, expiry |
| `conversionAssets` | Storage keys and metadata for each stored file (original, output), linked to a conversion |
| `figmaConnections` | Encrypted Figma token and account details per user |

Files themselves live in private storage. The `usageStatistics` collection named in the specification is not implemented.

## Endpoints

Every endpoint except `/api/auth/*` requires a session and only touches the caller's own data. Errors use `{ "error": { "code", "message" } }`.

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| `*` | `/api/auth/*` | Sign-up, sign-in, sign-out, session (Better Auth) |
| `POST` | `/api/v1/uploads` | Upload one file (multipart `file`); documents are queued immediately |
| `POST` | `/api/v1/conversions` | Queue a conversion `{ conversionId, options? }` (options required for raster images) |
| `GET` | `/api/v1/conversions/[id]` | Status and metadata |
| `DELETE` | `/api/v1/conversions/[id]` | Delete a conversion and its files (not while queued or running) |
| `POST` | `/api/v1/conversions/[id]/cancel` | Cancel a queued or running conversion |
| `GET` | `/api/v1/conversions/[id]/result` | Download the SVG (`?disposition=inline` to view) |
| `GET` | `/api/v1/conversions/[id]/original` | The stored original, for comparison |
| `POST` | `/api/v1/exports` | Export a conversion or editor markup as SVG, minified SVG or PNG |
| `GET` / `POST` / `DELETE` | `/api/v1/integrations/figma` | Connection status / connect with a token / disconnect |
| `POST` | `/api/v1/integrations/figma/import` | Import frames from a Figma file or frame link |

## Error codes

| Area | Codes |
| ---- | ----- |
| Authentication and limits | `UNAUTHENTICATED` (401), `RATE_LIMITED` and `TOO_MANY_JOBS` (429) |
| Requests | `INVALID_REQUEST` (400), `NOT_FOUND` (404), `TOO_LARGE` (413), `INVALID_SVG` (422), `INTERNAL_ERROR` (500) |
| Uploads | `FILE_MISSING`, `FILE_EMPTY`, `FILE_TOO_LARGE`, `UNSUPPORTED_FORMAT`, `DIMENSIONS_TOO_LARGE`, `CORRUPT_IMAGE` |
| Conversion state | `OPTIONS_REQUIRED`, `NOT_STARTABLE`, `NOT_CANCELLABLE`, `NOT_DELETABLE`, `NOT_READY`, `QUEUE_UNAVAILABLE` |
| Conversion results | `ENGINE_UNAVAILABLE`, `ENGINE_FAILED`, `INVALID_OUTPUT`, `PROCESSING_TIMEOUT`, `INPUT_MISSING`, `WORKER_FAILURE` |
| Figma | `NOT_CONFIGURED`, `INVALID_TOKEN`, `BAD_LINK`, `UNAVAILABLE` |

# Operations

## Environment variables

| Variable | Purpose |
| -------- | ------- |
| `MONGODB_URI`, `REDIS_URL` | Database and queue connections (required) |
| `BETTER_AUTH_SECRET` | Session signing secret, at least 32 characters (required by the web app) |
| `BETTER_AUTH_URL` | Public origin of the app |
| `STORAGE_DRIVER` | `local` (default) or `s3` |
| `STORAGE_ROOT` | Local files and job workspaces; never publicly served |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | S3-compatible storage |
| `SECRETS_ENCRYPTION_KEY` | 32-byte base64 key for stored secrets; the Figma integration is disabled without it |
| `FIGMA_API_BASE` | Figma API origin (overridable for tests) |
| `INKSCAPE_PATH`, `GHOSTSCRIPT_PATH` | Document-import tools (worker only) |

All variables are validated with Zod on first use; empty strings are treated as unset.

## Running it

| Command | Purpose |
| ------- | ------- |
| `npm run services:up` | Redis in Docker |
| `npm run dev`, `npm run worker` | Web app and a worker on the host |
| `docker compose --profile worker up -d` | Containerised worker with Inkscape and Ghostscript |
| `docker compose --profile s3 up -d` | SeaweedFS for local S3 testing (`npm run storage:create-bucket`) |
| `docker compose --profile app up -d` | Production-like web app (port 3001) and worker, both hardened |
| `docker compose --profile mongo up -d` | MongoDB, if not installed locally |
| `npm run cleanup` | Remove expired conversions and orphaned files (`-- --dry-run` to preview); the worker also runs it hourly |
| `npm run docs:pdf` | Capture fresh screenshots and rebuild this document |

## Retention and cleanup

Conversions expire 7 days after upload. The cleanup service removes expired conversions and their files, asset records without a conversion, stored files without an asset record (after a one-hour grace period) and stale job workspaces. Queued and running conversions are never removed.

## Deployment checklist

1. Set `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and, for Figma, `SECRETS_ENCRYPTION_KEY`.
2. Use `STORAGE_DRIVER=s3` with a bucket that blocks public access and has default encryption.
3. Run the web app from `Dockerfile` (Next.js standalone) and at least one worker from `Dockerfile.worker` if PDF/EPS/AI import is needed.
4. Keep the containers' hardening settings; restrict the worker's outbound network.
5. Serve over HTTPS so secure cookies and HSTS apply.
6. Verify the Figma integration with a real token and decide on email verification before opening sign-up.

# Testing and verification

## Automated tests

- **Unit tests (Vitest, 60 tests):** file-signature detection, image validation, BMP header parsing, storage key safety, conversion option validation, upload validation and the upload and workspace stores. From Phase 2 onwards no new unit tests were written by decision; later work is verified as described below.
- **End-to-end tests (Playwright, 14 tests):** Playwright starts the dev server and a worker and signs up a fresh user through the real form. The tests cover signed-out redirects and API rejection, sign-in errors, uploads and server-side rejection of a disguised file, navigation, the full upload → convert → edit → export → history → delete journey, and onboarding (first visit, skip, replay, shortcuts).

## Verification by phase

| Phase | Verified |
| ----- | -------- |
| 0 Foundation | Build, lint, typecheck, unit and E2E tests |
| 1 Upload and storage | Valid files stored and recorded; wrong type, oversized, over-dimension and corrupt files rejected; removal deletes file and record |
| 2 Queue and worker | Jobs move through their states; queued and running jobs cancel; re-runs work; no leftover workspaces |
| 3 Engines | Every mode produces SVG made only of vector elements; hostile SVG fully stripped; cancelling mid-trace kills the engine |
| 4 Editor MVP | Select, drag, recolour, undo/redo, nudge, delete, compare and export in a browser with no console errors |
| 5 History, export, settings | Preferences drive Convert and the editor; filters, exports and deletes; all export error cases; cleanup dry and real runs |
| 6 Document import | SVG, PDF, EPS and AI fixtures import correctly; raster-only PDF and legacy AI rejected; worker capability routing |
| 7 Advanced editor | Shapes, multi-select, group/ungroup without displacement, marquee, arrange, rename, lock, point editing, export |
| 8 Accounts and hardening | Cross-user access returns 404; 401 without a session; job limit and sign-in throttling return 429; full flow on S3; Figma against a mock; hardened containers convert end to end |
| 9 Onboarding and documentation | E2E onboarding tests; every tour stepped through on desktop and the phone tours on a 390 px viewport by the screenshot script |

# Known limitations and roadmap

## Current limitations

- Edits are not saved to the server; exporting is the save.
- Only the first page of a PDF is imported; embedded raster images in documents are dropped rather than traced.
- Corner optimisation, an output-size override and an SVGO on/off switch from the specification are not exposed; transparency is preserved automatically.
- Point editing cannot add points or convert corners to curves; there are no boolean operations and no drag-and-drop layer reordering. Dragging nested objects assumes their ancestors are not scaled or rotated.
- No pinch-to-zoom on touch devices.
- Preferences and tour progress are stored per browser, not per account.
- Usage statistics are not collected.

## Roadmap

1. Verify Figma against the live API; add an email provider for verification and password reset.
2. Move PNG rendering into the worker; restrict the worker's network.
3. Save editor documents to the server, with versions.
4. Store preferences and tour progress on the user record.
5. Potrace for monochrome once its licence is reviewed; more input formats (GIF, TIFF, AVIF, HEIC).
6. Richer path editing (add points, smooth/corner conversion, boolean operations) and layer drag-and-drop.
