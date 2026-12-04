# VectorForge — Phase Plan

This is the delivery plan for VectorForge. [`Claude.md`](../Claude.md) is the product specification; this document defines the order in which it is built and what "done" means for each phase.

Each phase ends in a working, tested state. Do not start a phase until the previous phase's exit criteria pass.

## Status

| Phase | Name                          | Status      |
| ----- | ----------------------------- | ----------- |
| 0     | Foundation                    | Done        |
| 1     | Upload and storage            | Done        |
| 2     | Job queue and worker          | Planned     |
| 3     | Conversion engines            | Planned     |
| 4     | Editor MVP                    | Planned     |
| 5     | History, export and settings  | Planned     |
| 6     | Vector document import        | Planned     |
| 7     | Advanced editor               | Planned     |
| 8     | Figma, hardening and launch   | Planned     |

## Decisions

These were settled before Phase 0 and apply to all phases.

| Decision         | Outcome                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| State management | Zustand only. See `Claude.md` §11 for store conventions and required comments.                                                             |
| API routes       | `Claude.md` §12 is incomplete; routes follow the §8 project tree under `/api/v1`.                                                          |
| Potrace          | GPL-2.0. Kept behind a feature flag until a licensing review. VTracer's binary mode is the default monochrome engine.                      |
| Branching        | Work happens on `develop`; `master` holds reviewed phases.                                                                                 |
| BMP input        | Sharp's prebuilt libvips cannot decode BMP. Phase 1 validates BMP with an in-house header reader; Phase 3 adds a full BMP decoder.         |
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

## Phase 2 — Job queue and worker

**Goal:** Conversions run in a background worker, never inside an HTTP request.

**Scope**

- Redis via `docker-compose.yml` (MongoDB optional in the same file).
- BullMQ queue in `src/server/queues/`; worker entry point `src/workers/conversion.worker.ts`.
- Retries with backoff, `JOB_LIMITS.processingTimeoutMs` timeout, cancellation, max 2 concurrent jobs per user, temp-file cleanup in `finally`.
- `POST /api/v1/conversions` (validate options, set status `QUEUED`, enqueue), `POST /api/v1/conversions/[id]/cancel`, `GET /api/v1/conversions/[id]/result`.
- Status lifecycle `UPLOADED → QUEUED → PROCESSING → OPTIMIZING → COMPLETED`, plus `FAILED` and `CANCELLED`.
- UI: options form on `/convert`, status polling, honest indeterminate state while processing.
- A placeholder "pass-through" engine is **not** allowed; until Phase 3 the worker fails jobs with `ENGINE_UNAVAILABLE`.

**Exit criteria:** a job moves through every state; cancellation and timeout work; worker crashes leave the job `FAILED`, not stuck.

---

## Phase 3 — Conversion engines

**Goal:** Real raster-to-vector conversion producing editable paths.

**Scope**

- Engine registry with explicit selection; never silently fall back to an incompatible engine.
- BMP pixel decoder feeding Sharp as raw RGBA (Sharp cannot read BMP).
- Sharp preprocessing: normalisation, resize to engine limits, denoise, background removal, alpha handling.
- VTracer via `@neplex/vectorizer` — verify on Windows and Linux first; fall back to the `vtracer` CLI if needed.
- Monochrome: VTracer binary mode by default; Potrace behind `ENABLE_POTRACE`.
- Post-processing pipeline: SVG validation → sanitisation (scripts, event handlers, external references) → SVGO → storage.
- Presets for the six modes; advanced settings revealed progressively and filtered by engine.

**Exit criteria:** fixture images produce SVGs made only of vector elements (no embedded `<image>`); sanitiser has dedicated tests.

---

## Phase 4 — Editor MVP

**Goal:** Edit conversion results in the browser.

**Scope**

- `SVGDocument` model with parse/serialise to and from markup.
- Command-based history (`MoveObjectCommand`, `ChangeFillCommand`, `ChangeStrokeCommand`, `DeleteObjectCommand`); deterministic undo/redo.
- Editor Zustand store; pointer interactions stay local and commit a command on release.
- Canvas: zoom, pan, fit to screen, actual size; selection and move; fill/stroke panel; layer panel; before/after comparison; SVG export.
- Keyboard shortcuts for core actions.

**Exit criteria:** round-trip parse/serialise tests; undo/redo tests for every command; e2e edit-and-export flow.

---

## Phase 5 — History, export and settings

**Scope**

- `/history`: server-rendered list of conversions with status, thumbnails and expiry.
- `scripts/cleanup-files.ts` removing expired files and records.
- `/api/v1/exports`: SVG, minified SVG, PNG preview.
- `/settings`: default presets and editor preferences (persisted per user).

---

## Phase 6 — Vector document import

**Scope**

- SVG import through the sanitiser.
- PDF, EPS and compatible AI import via the Inkscape CLI inside the worker (installed in the worker image, not via npm).
- Detect embedded raster content and report it instead of passing it off as vectors.

---

## Phase 7 — Advanced editor

**Scope:** path and node editing, multi-selection, grouping and ungrouping, shape tools, advanced layer management.

---

## Phase 8 — Figma, hardening and launch

**Scope**

- Figma cloud files through the REST API (local `.fig` files are not supported).
- Authentication; ownership checks on every conversion route (until then, any client that knows a conversion ID can read or delete it).
- Rate limiting, security review, CSP.
- Dockerfiles for web and worker; private object storage.
- Full e2e coverage of the main flow; marketing pages without fake claims.
