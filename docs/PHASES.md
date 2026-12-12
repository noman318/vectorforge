# VectorForge — Phase Plan

This is the delivery plan for VectorForge. [`Claude.md`](../Claude.md) is the product specification; this document defines the order in which it is built and what "done" means for each phase.

Each phase ends in a working, tested state. Do not start a phase until the previous phase's exit criteria pass.

## Status

| Phase | Name                          | Status      |
| ----- | ----------------------------- | ----------- |
| 0     | Foundation                    | Done        |
| 1     | Upload and storage            | Done        |
| 2     | Job queue and worker          | Done        |
| 3     | Conversion engines            | Done        |
| 4     | Editor MVP                    | Done        |
| 5     | History, export and settings  | Done        |
| 6     | Vector document import        | Done        |
| 7     | Advanced editor               | Done        |
| 8     | Figma, hardening and launch   | Done        |

## Decisions

These were settled before Phase 0 and apply to all phases.

| Decision         | Outcome                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| State management | Zustand only. See `Claude.md` §11 for store conventions and required comments.                                                             |
| API routes       | `Claude.md` §12 is incomplete; routes follow the §8 project tree under `/api/v1`.                                                          |
| Potrace          | GPL-2.0. Not installed until a licensing review; VTracer's binary mode handles monochrome and sketch. This deviates from the `Claude.md` §7 engine table. |
| VTracer binding  | `@neplex/vectorizer` 0.1.0, verified on Windows x64 and Linux x64 glibc/musl. Its abort signal is ignored mid-trace, so tracing runs in a killable child process. |
| Branching        | Work happens on `develop`; `master` holds reviewed phases.                                                                                 |
| BMP input        | Sharp's prebuilt libvips cannot decode BMP. Phase 1 validates BMP with an in-house header reader; Phase 3 adds a full BMP decoder.         |
| Testing          | From Phase 2 on, no new unit tests are written. Work is verified with typecheck, lint, build, the existing suites and manual API/UI runs. |
| Upload hardening | Raster uploads are re-encoded from decoded pixels before storage (EXIF/GPS, ICC, comments and appended polyglot payloads are dropped; BMP is stored as PNG). SVG sanitising is allowlist-based (elements, attributes, CSS properties), rejects DTD entities, and was checked against a 35-case attack corpus; the editor runs DOMPurify as a second pass on raw markup. |
| Document workers | PDF/EPS/AI jobs use a separate `documents` queue served only by workers that find Inkscape at startup (the Docker worker image). EPS is converted to PDF with Ghostscript (`-dSAFER`) first because Inkscape 1.2's EPS importer needs a display. |
| Accounts         | Email and password via Better Auth (MongoDB adapter). Sessions are httpOnly cookies; sign-in and sign-up are throttled by Better Auth. Can be extended with OAuth providers later. |
| Per-user limits  | Enforced since Phase 8: at most 2 queued/running jobs per user, plus per-user rate limits in Redis. |
| Figma            | Personal access tokens per user, encrypted with AES-256-GCM (`SECRETS_ENCRYPTION_KEY`, user ID bound as AAD). OAuth can replace this without changing the import pipeline. |
| Production storage | S3-compatible (`STORAGE_DRIVER=s3`): AWS S3, Cloudflare R2, MinIO, SeaweedFS. Bucket must block public access and enable default encryption. |
| CSP              | Header CSP without nonces (per the Next.js guide) so Cache Components keeps static shells; inline scripts are therefore allowed. |
| Upload records   | A `Conversion` is created at upload with status `UPLOADED`; `engine` and `options` stay empty until it is queued in Phase 2.               |

---

## Phase 0 — Foundation ✅

**Goal:** A clean, tested project skeleton that follows `Claude.md`.

**Scope**

- `src/` layout per `Claude.md` §8, `@/*` path alias.
- Tailwind theme tokens in `src/app/globals.css`, Geist fonts, reduced-motion handling.
- Root layout, `not-found`, `error` boundary.
- Marketing landing page and workspace shell (sidebar, Convert, History, Settings).
- Shared domain types (`src/types/conversion.ts`), central limits (`src/lib/config/limits.ts`), Zod option validation, server env validation.
- Conversion engine interface.
- First Zustand store (`workspace.store.ts`) as the reference implementation of §11.
- Vitest, Playwright, `typecheck` / `test` / `test:e2e` scripts.

**Exit criteria:** build, lint, typecheck, unit and e2e tests pass.

---

## Phase 1 — Upload and storage 🚧

**Goal:** Users can upload raster images; each file is validated, stored privately, and recorded in MongoDB.

**Scope**

- **Validation (server, authoritative)**
  - Detect the real format from file signature bytes; never trust the file name or client MIME type.
  - Accept PNG, JPEG, WebP and BMP only.
  - Enforce `UPLOAD_LIMITS` (25 MB, 10,000 × 10,000 px).
  - Decode with Sharp to read dimensions and reject corrupt files.
- **Storage:** a `StorageProvider` interface with a local-disk implementation under `STORAGE_ROOT`. Keys are server-generated; paths are checked to stay inside the storage root. Object storage replaces it in production.
- **Database:** Mongoose connection (cached across hot reloads), `Conversion` and `ConversionAsset` models. Binaries are never stored in MongoDB.
- **API**
  - `POST /api/v1/uploads` — multipart upload of one file; creates a `Conversion` with status `UPLOADED` and an `original` asset.
  - `GET /api/v1/conversions/[id]` — returns the conversion record.
  - `DELETE /api/v1/conversions/[id]` — removes an un-processed upload and its stored file.
- **UI (`/convert`)**
  - Drag-and-drop and file picker, multiple files, batch limit of 10.
  - Client-side pre-checks (type, size, batch count) for fast feedback.
  - Local thumbnail previews, real per-file upload progress (XHR), server verification state, error messages, remove/cancel.
  - Upload state in a Zustand store (`features/upload/store/upload.store.ts`); `File` objects and object URLs kept outside the store.

**Not in scope:** choosing conversion options, starting conversions (Phase 2), authentication (Phase 8).

**Exit criteria**

- Valid PNG/JPEG/WebP/BMP files are stored and recorded; the record is retrievable.
- Wrong type, oversized, over-dimension and corrupt files are rejected with clear error codes.
- Removing an upload deletes its file and record.
- Unit tests for signature detection, storage path safety, upload validation and the upload store; e2e test for the upload flow.

---

## Phase 2 — Job queue and worker ✅

**Goal:** Conversions run in a background worker, never inside an HTTP request.

**Scope**

- Redis 7.4 via `docker-compose.yml` (`npm run services:up`); MongoDB container available behind the `mongo` profile.
- BullMQ queue in `src/server/queues/conversion.queue.ts`; worker entry point `src/workers/conversion.worker.ts` (`npm run worker`), processor in `src/server/conversion/conversion.processor.ts`.
- Every run gets a fresh job ID stored on the conversion. All worker writes are guarded by that ID and an active status, so cancelled, deleted or re-queued conversions are never overwritten.
- Retries: 3 attempts with exponential backoff for transient errors; `ConversionFailure` errors (no engine, missing input, timeout) fail immediately.
- Timeout: `JOB_LIMITS.processingTimeoutMs`, enforced with an `AbortSignal` and a race so a stuck engine cannot hold the job.
- Cancellation: the record is set to CANCELLED first; waiting jobs are removed from Redis, running jobs notice within `cancellationPollMs` and discard output.
- Crashed workers: stalled jobs are retried once, then marked FAILED by the worker's `failed` handler.
- Temp files: each job gets a private workspace under `storage/temp/jobs`, removed in `finally`; stale workspaces are swept hourly.
- API: `POST /api/v1/conversions`, `POST /api/v1/conversions/[id]/cancel`, `GET /api/v1/conversions/[id]/result` (SVG download with CSP and `nosniff`); `DELETE` is allowed for any conversion that is not queued or running.
- UI: mode picker with presets, "Convert N files", status polling every `statusPollMs`, indeterminate Converting/Optimizing states, cancel, retry, SVG download. Removing a converted, failed or cancelled row only clears it from the list; it stays in History.
- The engine registry is empty: jobs fail with `ENGINE_UNAVAILABLE` until Phase 3. No placeholder output is produced.

**Exit criteria (met):** a job moves through QUEUED → PROCESSING → FAILED with a clear message; queued and running jobs can be cancelled; re-running from FAILED/CANCELLED works; no workspaces or orphaned files remain.

---

## Phase 3 — Conversion engines ✅

**Goal:** Real raster-to-vector conversion producing editable paths.

**Scope**

- Engine registry (`src/server/conversion/engines/registry.ts`) with explicit selection; jobs fail with `ENGINE_UNAVAILABLE` instead of falling back.
- VTracer engine (`engines/raster/vtracer.engine.ts`) running in a child process (`vtracer-process.ts`) that is killed on cancel or timeout.
- Preprocessing (`preprocess/prepare-raster.ts`): decode (BMP via `bmp-decoder.ts`), EXIF orientation, downscale to `TRACE_LIMITS`, median denoise, then
  - colour modes: optional border flood-fill background removal, palette quantisation to exactly `colorCount` colours;
  - monochrome modes: flatten on white, threshold.
- Post-processing (`optimize/finalize-svg.ts`): validation → allowlist sanitiser (`sanitize/svg-sanitizer.ts`) → SVGO `preset-default` multipass → `viewBox` set to the traced size and `width`/`height` to the original image size. Empty results fail with `INVALID_OUTPUT`.
- Presets tuned per mode; option → VTracer mapping in `vtracer.config.ts`.
- UI: "Advanced settings" disclosure showing only the controls relevant to the mode (colours or threshold, detail, smoothing, simplification, noise reduction, background removal), reset to preset, result thumbnail, open SVG in a new tab.

**Not in scope / follow-ups:** corner optimisation, output dimension override and an SVGO on/off toggle (§5.3) are not exposed yet; transparency is preserved automatically rather than configurable.

**Exit criteria (met):** fixtures in every mode produce SVGs made only of vector elements (no `<image>`); hostile SVG input is fully stripped by the sanitiser; cancelling mid-trace kills the engine process and leaves no files behind.

---

## Phase 4 — Editor MVP ✅

**Goal:** Edit conversion results in the browser.

**Scope**

- Route `/editor/[jobId]` (the conversion ID); params are read inside `<Suspense>` as Cache Components requires. Non-completed conversions show an explanation instead of the editor. Completed rows on `/convert` link to it.
- Document model (`features/editor/editor.types.ts`): groups, shapes (`path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`) and read-only raw nodes for anything else. Browser-side parse (`document/parse-svg.ts`) and serialise (`document/serialize-svg.ts`).
- Commands as plain data (`history/commands.ts`): move, change fill, change stroke, set visibility, delete. Pure apply/revert; continuous edits (colour picker drags, held arrow keys) merge into one undo step; 200-entry history.
- Editor store (`features/editor/store/editor.store.ts`, Zustand): document, selection, history, zoom/pan, tool, compare toggle, unexported-edits flag.
- Canvas: wheel pan, Ctrl/⌘ + wheel zoom around the cursor, Space/hand tool/middle-button pan, fit and actual size, click to select (top-level object; nested objects via the layers panel), drag to move. Drags and pans update the DOM directly and commit one command on release.
- Layers panel (desktop), properties panel (tablet and up) with fill, stroke, stroke width, offset and delete.
- Before/after: original upload (`GET /api/v1/conversions/[id]/original`) under the vector with a draggable, keyboard-accessible divider.
- Export downloads `<name>-edited.svg` from the model; leaving with unexported edits prompts a browser warning.
- Shortcuts: undo/redo, Delete, Esc, arrows (Shift ×10), V/H, +/−, Shift+1 fit, Shift+0 actual size, Ctrl/⌘+E export.
- Phones get the canvas, fit, compare and export only.

**Known limits:** edits are not saved to the server (export is the save); dragging a nested object assumes its ancestors are not scaled or rotated; no pinch-to-zoom on touch yet; a missing conversion renders the not-found page with HTTP 200 because the response is already streaming (the page is marked `noindex`).

**Exit criteria (met):** verified in a browser against a real conversion: select, drag, recolour, undo ×2, redo, nudge, delete + undo, compare, export (no `<image>` in output, no console errors).

---

## Phase 5 — History, export and settings ✅

**Scope**

- **Retention:** every upload gets `expiresAt` (7 days, `RETENTION` in `lib/config/limits.ts`). `server/maintenance/cleanup.service.ts` removes expired conversions (records from before expiry tracking fall back to `createdAt`), asset records without a conversion, stored files without an asset record (after a 1-hour grace period) and stale job workspaces. Run with `npm run cleanup` (`-- --dry-run` to report only); the worker also runs it hourly. Queued and running conversions are never removed.
- **`/history`:** server-rendered, newest first, 20 per page, status filter via `?status=`, thumbnails (SVG result or original), metadata, local creation time and relative expiry. Edit, export (SVG / minified SVG / PNG) and delete with inline confirmation. Delete is a Server Action that validates the ID and calls `refresh()`.
- **`POST /api/v1/exports`:** `source` is a stored conversion or editor markup; `format` is `svg`, `svg-min` or `png` (width ≤ 4096 px). Markup passes the allowlist sanitiser before SVGO or librsvg touch it. Errors: 400 invalid request, 404 missing conversion, 409 not completed, 413 too large, 422 not an SVG.
- **Editor export:** split button — main action uses the default format (also Ctrl/⌘+E), menu offers all formats; errors are shown in the toolbar. Plain SVG is still produced in the browser.
- **`/settings`:** default mode, advanced settings open by default, editor initial zoom, transparency checkerboard, default export format, PNG scale. Stored in a persisted Zustand store (`store/preferences.store.ts`) — in this browser only until accounts exist (Phase 8).

**Known limits:** PNG rendering runs inside the HTTP request (bounded by the 4096 px limit) rather than in the worker; History shows every conversion because there are no users yet.

**Exit criteria (met):** verified in a browser and with API calls: preferences persist and drive Convert and the editor; History filters, exports and deletes; all export formats and error cases; hostile markup stripped before rendering; cleanup dry run and real run remove exactly the expired and orphaned data while keeping files inside the grace period.

---

## Phase 6 — Vector document import ✅

**Scope**

- **Detection** by content (`server/validation/document-validation.ts`): SVG (after BOM, prolog, comments, DOCTYPE), PDF (`%PDF-`), EPS (`EPSF` header or DOS EPS binary), PDF-compatible AI (PDF content with `.ai` name). Legacy PostScript-only AI and plain PostScript are rejected with instructions. SVG uploads are capped at 10 MB and fully sanitised at upload.
- **Automatic import:** documents need no options, so their conversion is queued at upload (`engine: svg-import` or `inkscape`). Retry works without options.
- **SVG import** (`engines/documents/svg-import.engine.ts`): passthrough into post-processing. `<style>` rules are inlined before sanitising so class-based colours (Illustrator, Figma) survive; `<a>` and `<switch>` become groups so wrapped artwork is kept.
- **PDF / EPS / AI** (`engines/documents/inkscape.engine.ts`): Inkscape CLI, first page only, text converted to paths, preferences isolated per job, killed on cancel/timeout. EPS goes through Ghostscript first.
- **Sizing:** document mode in `finalizeSvg` keeps the document's own size, converts `mm`/`pt`/`in`… to px and adds a missing viewBox.
- **Embedded rasters:** removed by the sanitiser, counted, and reported as warnings stored on the conversion (`warnings[]`), shown on Convert and History. Documents with only raster content fail with an explanation.
- **Docker worker:** `Dockerfile.worker` (Node 24, Inkscape 1.2, Ghostscript 10) and a `worker` compose profile sharing `./storage` with the host. `INKSCAPE_PATH` / `GHOSTSCRIPT_PATH` configure the executables.
- **UI:** upload accepts SVG/PDF/EPS/AI, "Importing"/"Imported" labels, file icon for formats a browser cannot preview, warnings, editor comparison disabled for PDF/EPS/AI originals.

**Known limits:** only the first PDF page is imported; embedded raster images are dropped rather than traced; Ghostscript and poppler parse untrusted files inside the worker container — run it with no network access and minimal privileges in production (Phase 8).

**Exit criteria (met):** SVG (with styles, switch, links, script, embedded image), PDF, EPS and AI fixtures import to correct vector output; raster-only PDF and legacy AI are rejected with clear messages; worker capability routing verified (host worker without Inkscape never takes document jobs).

---

## Phase 7 — Advanced editor ✅

**Scope**

- **Multi-selection:** Shift-click on the canvas, drag across empty space (marquee, Shift adds), Ctrl/⌘- or Shift-click in Layers, Ctrl/⌘+A. Moves, nudges, deletes, fill and stroke apply to the whole selection as one undo step; differing values show as "Mixed".
- **Group / ungroup** (Ctrl/⌘+G, Ctrl/⌘+Shift+G): siblings only; the group takes the topmost member's place. Ungrouping pushes the group's offset, transform, paint and opacity down into its children so nothing moves or changes colour.
- **Layer management:** arrange forward/backward/front/back (Ctrl/⌘+] / [ with Shift), rename by double-click, lock/unlock (locked and hidden content cannot be selected on the canvas), group children listed top-first.
- **Shape tools:** rectangle (R), ellipse (E), line (L); Shift constrains to square, circle or 45°; a click without dragging adds a default-size shape; the new shape is selected and the select tool restored.
- **Point editing** (double-click a path, Enter, or "Edit points"): path data normalised with `svgpath` to absolute M/L/C/Q/A/Z; drag anchors (handles follow, closed start/end stay joined) and control points; select a point and press Delete to remove it (a subpath keeps at least two points). Handles follow the path's full transform.
- **History:** new commands — `rename`, `setLocked`, `updatePath`, `structure` (group/ungroup/reorder/add, stored as the parent's child list before and after) and `batch` (several commands as one step). All remain pure apply/revert.

**Known limits:** dragging a nested object or point assumes ancestors are not scaled or rotated for the drag delta (handles themselves are placed correctly); no adding points, converting corners to curves, or boolean operations yet; no drag-and-drop reordering in the layers panel (arrange buttons and shortcuts instead); grouping requires siblings.

**Exit criteria (met):** verified in a browser on a real conversion: draw rect and Shift-circle, Shift-click multi-select, group, move, ungroup without displacement, undo/redo, marquee select, send to back, rename, lock blocks canvas selection, point drag + undo, point delete, export contains the group and new shapes without editor attributes, no console errors.

---

## Phase 8 — Figma, hardening and launch ✅

**Scope**

- **Accounts:** `/sign-up`, `/sign-in`, sign-out in the sidebar. `src/proxy.ts` redirects signed-out visitors away from workspace pages (optimistic cookie check); every route handler, page data read and Server Action verifies the session itself.
- **Ownership:** every conversion query is scoped to the signed-in user (`OwnerId` in `conversion-records.service.ts`); foreign IDs return 404. Only internal cleanup uses system access.
- **Limits:** 2 concurrent jobs per user (429 `TOO_MANY_JOBS`); Redis fixed-window rate limits for uploads, conversions, exports and Figma imports (429 with `Retry-After`; fails open if Redis is down). Sign-in limited to 5/min and sign-up to 10/hour per client.
- **Security headers:** CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS in production, no `X-Powered-By`. File responses keep their own sandboxing CSP.
- **Figma:** connect a personal access token in Settings (verified with `/v1/me`, stored encrypted); import a file (first-page frames, up to 10) or a single frame by link from Convert. Frames are rendered by Figma as SVG and go through the normal SVG import (sanitiser, warnings). Download URLs are restricted to Figma image hosts (SSRF guard) and size-capped. Local `.fig` files are rejected with guidance.
- **Storage:** `S3Storage` alongside local disk; `npm run storage:create-bucket`; SeaweedFS under the `s3` compose profile for local testing.
- **Docker:** `Dockerfile` (Next.js standalone, ~280 MB) and `Dockerfile.worker` (Inkscape + Ghostscript). The `app` compose profile runs both as non-root with read-only root filesystems, private `/tmp`, all capabilities dropped and `no-new-privileges`.
- **End-to-end tests:** Playwright starts the dev server and worker, signs up a user through the UI, and covers signed-out protection, sign-in errors, uploads and the full upload → convert → edit → export → history → delete journey (10 tests).

**Verified:** cross-user access (read, original, delete, start, export) returns 404; unauthenticated API 401; workspace redirects; job limit 429; sign-in throttling 429; full flow on S3 storage with objects removed on delete; Figma connect/import/disconnect against a local API mock, including script removal and SSRF blocking; token stored encrypted; containerised web + worker convert end to end.

**Known limits / before going live:**
- The Figma integration was tested against a mock of the Figma REST API, not the live API; verify with a real token before release.
- Email verification and password reset need an email provider and are not enabled.
- PNG export rendering still runs in the web request (bounded at 4096 px).
- Run the worker with no outbound network access except MongoDB, Redis and storage; PDF/EPS parsing uses Ghostscript and poppler on untrusted files.
- Existing conversions from before accounts have no owner and are only reachable by the cleanup job, which removes them when they expire.
