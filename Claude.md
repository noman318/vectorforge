# VectorForge — AGENTS.md

> **Purpose:** This document is the authoritative product specification, architecture guide, and coding-agent instruction manual for VectorForge. Every coding agent must read and follow it before making changes.

---

# 1. Project Overview

## Product Identity

- **Product Name:** VectorForge
- **Category:** Professional Image-to-SVG Converter and Vector Editor
- **Application Type:** Full-stack web application
- **Primary Framework:** Next.js App Router
- **Language:** TypeScript
- **Styling:** Tailwind CSS only

## Product Vision

VectorForge is a professional tool for converting raster images into editable SVG vector graphics and importing existing vector documents.

The application should provide:

1. High-quality raster-to-vector conversion.
2. Multi-colour and monochrome tracing.
3. Importing existing vector documents.
4. Advanced SVG editing.
5. Layer and path management.
6. SVG optimization and sanitization.
7. Multiple export capabilities.
8. Figma integration.
9. Conversion history and file management.

The primary goal is to generate **actual editable vector geometry**, not simply place a raster image inside an SVG document.

## Product Principles

- Accuracy over exaggerated marketing claims.
- Real functionality over mock implementations.
- Professional editing experience over generic dashboards.
- Performance over unnecessary complexity.
- Security over convenience.
- Minimal and purposeful UI.
- Maintainable architecture.
- Honest format compatibility.

VectorForge must feel like a serious creative application rather than a generic AI SaaS dashboard.

---

# 2. Non-Negotiable Technology Stack

All implementation decisions must follow this stack unless explicitly changed by the project owner.

| Category              | Technology                           |
| --------------------- | ------------------------------------ |
| Full-stack framework  | Next.js stable                       |
| Routing               | Next.js App Router                   |
| Language              | TypeScript                           |
| UI library            | React                                |
| Styling               | Tailwind CSS only                    |
| Global theme          | Tailwind CSS theme tokens            |
| UI components         | Ant Design where necessary           |
| Icons                 | Lucide or Ant Design Icons           |
| State management      | Zustand                              |
| Database              | MongoDB                              |
| ODM                   | Mongoose                             |
| Validation            | Zod                                  |
| Image processing      | Sharp                                |
| Vector tracing        | VTracer                              |
| Monochrome tracing    | Potrace, subject to licensing review |
| Document conversion   | Inkscape CLI                         |
| SVG optimization      | SVGO                                 |
| Background processing | BullMQ                               |
| Queue storage         | Redis                                |
| Unit testing          | Vitest                               |
| E2E testing           | Playwright                           |
| Worker runtime        | Node.js                              |

## Framework Rules

1. Use only Next.js as the full-stack framework.
2. Do not introduce a separate Vite frontend.
3. Do not introduce an Express backend.
4. Use Next.js Route Handlers for HTTP APIs.
5. Use Server Components by default.
6. Use Client Components only where browser interaction or client state is required.
7. Use Server Actions where appropriate for application mutations.
8. Run long-running conversion operations through background workers.
9. Use stable production releases of dependencies.
10. Avoid experimental packages unless explicitly approved.

## TypeScript Rules

- Enable strict TypeScript mode.
- Avoid `any`.
- Use `unknown` at untrusted data boundaries and narrow it.
- Define reusable interfaces and types.
- Use discriminated unions for application states.
- Validate incoming API data at runtime.
- Avoid unnecessary type assertions.
- Keep domain types independent of UI components.

---

# 3. Tailwind CSS Design Architecture

**IMPORTANT: Tailwind CSS is the only styling system allowed in VectorForge.**

Do not use:

- SCSS
- Sass
- CSS Modules
- Styled Components
- Emotion
- Separate utility CSS frameworks
- Component-specific stylesheets

Use Tailwind CSS utility classes for all components and layouts.

## Global CSS

The global stylesheet must be:

`src/app/globals.css`

Use the Tailwind theme configuration as the centralized source of design tokens.

Initial theme:

```css
@import "tailwindcss";

@theme {
  /* Backgrounds */
  --color-vf-bg: #f5f6f7;
  --color-vf-surface: #ffffff;
  --color-vf-surface-muted: #f0f2f4;
  --color-vf-surface-inset: #e9edf0;

  /* Typography */
  --color-vf-text: #171a1d;
  --color-vf-text-secondary: #5f6872;
  --color-vf-text-tertiary: #87909a;

  /* Borders */
  --color-vf-border: #dfe3e7;
  --color-vf-border-strong: #c9d0d7;

  /* Primary accent */
  --color-vf-accent: #236b5b;
  --color-vf-accent-hover: #1b594b;
  --color-vf-accent-soft: #e7f1ed;
  --color-vf-on-accent: #ffffff;

  /* Semantic colors */
  --color-vf-danger: #b42318;
  --color-vf-warning: #946200;
  --color-vf-success: #237a4b;
  --color-vf-info: #2563a6;

  /* Radius */
  --radius-vf-sm: 6px;
  --radius-vf-md: 10px;
  --radius-vf-lg: 14px;

  /* Shadows */
  --shadow-vf-panel: 0 1px 2px rgb(16 24 40 / 5%);
  --shadow-vf-popover: 0 8px 28px rgb(16 24 40 / 12%);
}
```

Use the theme through Tailwind classes:

```tsx
<div className="bg-vf-bg text-vf-text">
  <div className="rounded-vf-md border border-vf-border bg-vf-surface p-4">
    VectorForge
  </div>
</div>
```

Do not repeatedly hardcode hex values in components.

## Styling Rules

- All component styling must use Tailwind utility classes.
- Keep global CSS limited to Tailwind imports, theme configuration, and essential base styles.
- Use shared theme tokens for colors.
- Maintain consistent spacing and typography.
- Avoid arbitrary values when an existing theme token or standard utility is appropriate.
- Use responsive Tailwind utilities.
- Use accessible focus-visible styles.
- Respect reduced-motion preferences.
- Keep Ant Design components visually consistent with the VectorForge theme.

Ant Design is a component library, not a replacement styling system. Avoid introducing custom SCSS or CSS Modules to customize it.

---

# 4. No-Slop UI/UX Design Direction

## Design Identity

VectorForge should look like a professional desktop creative application.

Visual direction:

- Minimal.
- Technical.
- Precise.
- Professional.
- Clean.
- Editorial.
- Functional.

The canvas and artwork must receive the most visual attention.

## Avoid These Design Patterns

- Generic AI SaaS dashboard layouts.
- Purple and blue gradients everywhere.
- Glassmorphism.
- Glowing backgrounds.
- Decorative gradient blobs.
- Excessive rounded cards.
- Unnecessary shadows.
- Too many badges.
- Emoji as interface icons.
- Fake analytics.
- Fake testimonials.
- Fake customer logos.
- Fake processing statistics.
- Decorative charts without real data.
- Unnecessary animations.
- Large empty dashboard sections.
- Oversized marketing text inside the workspace.
- Buttons that do nothing.

## Typography

- Use a highly readable sans-serif font.
- Use monospace typography for dimensions, technical metadata, and SVG values.
- Use a consistent heading hierarchy.
- Use tabular numbers for measurements and processing times.
- Avoid unnecessary font combinations.

## Spacing

Use a consistent spacing scale:

| Token    | Value |
| -------- | ----: |
| Space 1  |   4px |
| Space 2  |   8px |
| Space 3  |  12px |
| Space 4  |  16px |
| Space 5  |  20px |
| Space 6  |  24px |
| Space 8  |  32px |
| Space 10 |  40px |
| Space 12 |  48px |

## Icons

- Use Lucide or Ant Design Icons.
- Maintain consistent icon sizes.
- Use labels for ambiguous actions.
- Icon-only buttons require accessible labels and tooltips.
- Never use emoji as a replacement for interface icons.

## Interaction Design

Every interactive element must have real functionality.

Implement:

- Hover states.
- Focus states.
- Active states.
- Disabled states.
- Loading states.
- Success states.
- Error states.
- Empty states.

Do not create decorative controls that imply functionality that has not been implemented.

## Responsive Design

Desktop is the primary editing environment.

Support:

- Desktop: complete editor.
- Tablet: conversion, preview, and core editing.
- Mobile: upload, conversion status, preview, and export.

Do not force the complete node-editing workspace into an uncomfortable mobile layout.

---

# 5. Main Application Features

## 5.1 Upload System

Requirements:

- Drag-and-drop upload.
- File selection.
- Multiple file uploads.
- File validation.
- File previews.
- Upload progress.
- File removal.
- Upload error handling.
- Batch processing support.

Initial configurable limits:

- Maximum file size: 25 MB.
- Maximum batch size: 10 files.
- Maximum dimensions: 10,000 × 10,000 pixels.
- Maximum concurrent jobs per user: 2.
- Processing timeout: configurable, initially 120 seconds.

These are initial development limits, not permanent product guarantees. Keep them in centralized configuration.

## 5.2 Conversion Modes

Support these conversion modes:

| Mode         | Purpose                               |
| ------------ | ------------------------------------- |
| Monochrome   | Black-and-white tracing               |
| Color        | Multi-colour tracing                  |
| Logo         | Clean logo vectorization              |
| Illustration | Detailed illustration tracing         |
| Sketch       | Sketch and line-art tracing           |
| Photograph   | Artistic approximation of photographs |

Photograph vectorization is an approximation, not a pixel-perfect conversion.

## 5.3 Advanced Conversion Settings

Provide controls for:

- Color count.
- Detail level.
- Threshold.
- Smoothing.
- Noise reduction.
- Path simplification.
- Corner optimization.
- Background removal.
- Transparency handling.
- Output dimensions.
- SVG optimization.

Only display settings relevant to the selected engine and mode.

Use sensible presets and expose advanced controls progressively.

## 5.4 SVG Editor

The SVG editor is one of the most important features.

### MVP capabilities

- SVG preview.
- Zoom in/out.
- Pan.
- Fit to screen.
- Actual-size view.
- Select objects.
- Move objects.
- Edit fill color.
- Edit stroke.
- Delete objects.
- Layer panel.
- Undo.
- Redo.
- Before/after comparison.
- SVG export.

### Advanced capabilities

- Path editing.
- Node editing.
- Multi-selection.
- Grouping.
- Ungrouping.
- Shape tools.
- Keyboard shortcuts.
- Advanced layer management.

Use an explicit editor document model rather than treating arbitrary SVG markup as the only source of truth.

Example:

```ts
export interface SVGDocument {
  id: string;
  width: number;
  height: number;
  viewBox: string;
  elements: SVGElementNode[];
}
```

Use command-based operations where practical:

- MoveObjectCommand
- ChangeFillCommand
- DeleteObjectCommand
- UpdatePathCommand
- GroupObjectsCommand

Undo and redo must be deterministic.

Keep transient pointer interactions local to the editor. Avoid writing every mouse movement into the Zustand store; commit the final result as a command when the interaction ends.

---

# 6. File Format Support

Clearly distinguish raster conversion from vector-document import.

## Raster Formats

### MVP

- PNG
- JPG
- JPEG
- WebP
- BMP

### Future

- GIF
- TIFF
- AVIF
- HEIC

Raster images require actual vectorization.

## Vector and Design Formats

| Format | Handling                          |
| ------ | --------------------------------- |
| SVG    | Native vector import              |
| PDF    | Inkscape import                   |
| EPS    | Inkscape import                   |
| AI     | Compatible Illustrator files only |
| Figma  | Figma REST API                    |
| PSD    | Future                            |
| Sketch | Future                            |
| CDR    | Future                            |
| DXF    | Future                            |

Important limitations:

- AI compatibility depends on the document and importer.
- Figma cloud files are handled through the API.
- Do not assume local `.fig` files can be imported through the Figma API.
- PDF or AI files may contain embedded raster images.
- Embedded raster content must be identified and treated separately.

Never advertise unsupported formats as implemented.

---

# 7. Conversion Engine Architecture

Use an adapter-based architecture.

## Conversion Interface

```ts
export type ConversionMode =
  | "bw"
  | "color"
  | "logo"
  | "illustration"
  | "sketch"
  | "photograph";

export interface ConversionOptions {
  mode: ConversionMode;
  detailLevel: number;
  colorCount: number;
  smoothing: number;
  threshold?: number;
  noiseReduction?: number;
  pathSimplification?: number;
  removeBackground: boolean;
}

export interface ConversionResult {
  outputPath: string;
  format: "svg";
  width: number;
  height: number;
  processingTimeMs: number;
}

export interface ConversionEngine {
  id: string;

  supports(inputFormat: string, mode: ConversionMode): boolean;

  convert(
    inputPath: string,
    options: ConversionOptions,
  ): Promise<ConversionResult>;
}
```

## Engine Responsibilities

### Sharp

- Image decoding.
- Resizing.
- Normalization.
- Preprocessing.
- Metadata extraction.

### VTracer

- Primary multi-colour tracing.
- Illustrations.
- Complex raster images.
- Colour-based vectorization.

Verify the chosen Node, native, or WASM integration before adopting it.

### Potrace

- Monochrome tracing.
- Logos.
- Signatures.
- Silhouettes.

Review its GPL licensing implications before commercial distribution.

### Inkscape

- PDF import.
- EPS import.
- Compatible AI import.
- SVG processing and document conversion.

Inkscape is an external executable installed in the worker environment, not an assumed npm dependency.

### SVGO

- SVG optimization.
- Path optimization.
- Output cleanup.

### SVG Sanitizer

- Remove unsafe scripts.
- Remove event handlers.
- Remove dangerous external references.
- Validate imported SVG content.

## Engine Selection

| Input                 | Processing                 |
| --------------------- | -------------------------- |
| Raster + monochrome   | Potrace                    |
| Raster + multi-colour | VTracer                    |
| PDF                   | Inkscape                   |
| EPS                   | Inkscape                   |
| Compatible AI         | Inkscape                   |
| SVG                   | Native SVG import pipeline |
| Figma cloud file      | Figma REST API             |

Do not silently select an incompatible engine.

---

# 8. Next.js Application Architecture

Use one Next.js repository.

No separate frontend or Express backend.

## Project Structure

```text
vectorforge/
│
├── public/
│   ├── images/
│   ├── icons/
│   └── fonts/
│
├── src/
│   │
│   ├── app/
│   │   ├── (marketing)/
│   │   │   ├── page.tsx
│   │   │   ├── about/
│   │   │   │   └── page.tsx
│   │   │   └── pricing/
│   │   │       └── page.tsx
│   │   │
│   │   ├── (workspace)/
│   │   │   ├── layout.tsx
│   │   │   ├── convert/
│   │   │   │   └── page.tsx
│   │   │   ├── editor/
│   │   │   │   └── [jobId]/
│   │   │   │       └── page.tsx
│   │   │   ├── history/
│   │   │   │   └── page.tsx
│   │   │   └── settings/
│   │   │       └── page.tsx
│   │   │
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── uploads/
│   │   │       │   └── route.ts
│   │   │       ├── conversions/
│   │   │       │   ├── route.ts
│   │   │       │   └── [id]/
│   │   │       │       ├── route.ts
│   │   │       │       ├── result/
│   │   │       │       │   └── route.ts
│   │   │       │       └── cancel/
│   │   │       │           └── route.ts
│   │   │       ├── exports/
│   │   │       │   └── route.ts
│   │   │       └── integrations/
│   │   │           └── figma/
│   │   │               └── route.ts
│   │   │
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   ├── not-found.tsx
│   │   └── error.tsx
│   │
│   ├── components/
│   │   ├── common/
│   │   ├── navigation/
│   │   └── feedback/
│   │
│   ├── features/
│   │   ├── upload/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── upload.types.ts
│   │   │   └── upload.service.ts
│   │   │
│   │   ├── conversion/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── conversion.types.ts
│   │   │   └── conversion.service.ts
│   │   │
│   │   ├── editor/
│   │   │   ├── components/
│   │   │   ├── canvas/
│   │   │   ├── tools/
│   │   │   ├── nodes/
│   │   │   ├── layers/
│   │   │   ├── history/
│   │   │   └── editor.types.ts
│   │   │
│   │   └── export/
│   │       ├── components/
│   │       └── export.service.ts
│   │
│   ├── server/
│   │   ├── config/
│   │   ├── database/
│   │   ├── storage/
│   │   ├── validation/
│   │   ├── conversion/
│   │   │   ├── engines/
│   │   │   │   ├── interfaces/
│   │   │   │   ├── raster/
│   │   │   │   ├── documents/
│   │   │   │   └── registry.ts
│   │   │   ├── preprocess/
│   │   │   ├── optimize/
│   │   │   ├── sanitize/
│   │   │   └── conversion.service.ts
│   │   ├── queues/
│   │   └── integrations/
│   │       └── figma/
│   │
│   ├── workers/
│   │   └── conversion.worker.ts
│   │
│   ├── store/                # Global Zustand stores (see §11)
│   │   └── workspace.store.ts
│   │
│   ├── hooks/
│   ├── lib/
│   ├── types/
│   └── utils/
│
├── scripts/
│   └── cleanup-files.ts
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── storage/
│   ├── uploads/
│   ├── outputs/
│   └── temp/
│
├── .env.example
├── .gitignore
├── package.json
├── next.config.ts
├── tsconfig.json
├── eslint.config.mjs
└── Dockerfile
```

## Architecture Boundaries

### app/

- Routing.
- Layouts.
- Route Handlers.
- Loading states.
- Error boundaries.
- Page-level composition.

### features/

- Feature-specific components.
- Feature-specific hooks.
- UI logic.
- Feature types.

### server/

- Database.
- Storage.
- Conversion engines.
- Queue management.
- Validation.
- External integrations.
- Business logic.

Use `import "server-only"` in modules that must never be bundled for the browser.

### workers/

Contains worker entry points only. Reusable business logic remains in `server/`.

### components/

Contains genuinely reusable application components.

Do not move feature-specific components here prematurely.

### storage/

Local development storage only.

- Must be gitignored.
- Must not be publicly served.
- Production should use private object storage.

---

# 9. Background Worker Architecture

CPU-intensive conversion must not execute inside a normal HTTP request.

## Processing Flow

1. User uploads a file.
2. Next.js Route Handler validates the file.
3. File is stored privately.
4. Conversion record is created.
5. Job is added to BullMQ.
6. Worker receives the job.
7. Worker runs the selected engine.
8. Output SVG is validated.
9. Output is sanitized.
10. Output is optimized.
11. Output is stored.
12. Database status is updated.
13. UI receives updated job status.

## Job Lifecycle

```text
UPLOADED
   |
QUEUED
   |
PROCESSING
   |
OPTIMIZING
   |
COMPLETED
```

Failure and cancellation states:

- FAILED
- CANCELLED

Never fake job progress.

When exact progress is unavailable, show an honest indeterminate processing state.

The worker must support:

- Retry handling.
- Job failure handling.
- Cancellation requests.
- Timeout management.
- Temporary file cleanup.
- Concurrency limits.

---

# 10. Database Architecture

Use MongoDB and Mongoose.

## Collections

- users
- conversions
- conversionAssets
- figmaConnections
- usageStatistics

Never store original file binaries in MongoDB.

Store files in private storage and persist their metadata and storage keys.

## Conversion Model

```ts
export interface Conversion {
  _id: string;

  userId?: string;

  originalFile: {
    filename: string;
    format: string;
    size: number;
    width?: number;
    height?: number;
  };

  engine: string;

  options: {
    mode: string;
    detailLevel: number;
    colorCount: number;
    smoothing: number;
  };

  status:
    | "UPLOADED"
    | "QUEUED"
    | "PROCESSING"
    | "OPTIMIZING"
    | "COMPLETED"
    | "FAILED"
    | "CANCELLED";

  output?: {
    filename: string;
    format: "svg";
    size: number;
    width: number;
    height: number;
  };

  processingTimeMs?: number;

  error?: {
    code: string;
    message: string;
  };

  createdAt: Date;
  updatedAt: Date;
  expiresAt?: Date;
}
```

Use shared types for conversion statuses and options. Do not duplicate string unions across features.

---

# 11. State Management

**Use Zustand for all shared client state.** Do not introduce Redux, Redux Toolkit, Jotai, MobX, or React Context as a state store.

## Zustand Conventions

- One store per domain, e.g. `useUploadStore`, `useEditorStore`. Global stores live in `src/store/`; stores that serve a single feature live in that feature's folder (`src/features/<feature>/store/`).
- Use the `create<State>()(...)` curried form so TypeScript infers the store type.
- Split each store type into a `State` (data) interface and an `Actions` interface. Store data and actions in the same store.
- Components must read state through selectors: `useEditorStore((s) => s.zoom)`. Never subscribe to the whole store. Use `useShallow` when a selector returns an object or array.
- Keep state updates immutable. Add the `immer` middleware only when nested updates become hard to read.
- Put all derived logic in pure helper functions or selectors, not duplicated in components.
- Use the `devtools` middleware in development, with a store name and named actions.
- Use the `persist` middleware only for small per-user preferences (e.g. editor settings). Never persist documents, files, or server data.
- Provide a `reset()` action on every store so tests and route changes can return to the initial state.
- Stores are client-only. Never import a store from a Server Component or from `src/server/`.

### Required comments

Every store file must be documented so its state can be maintained safely:

1. A file-level comment explaining what the store owns, what it must **not** own, and which components use it.
2. A comment on each state field describing its meaning, units (e.g. zoom as a scale factor, coordinates in SVG user units), and valid range or values.
3. A comment on each action describing what it changes, any side effects, and invariants it preserves (e.g. "clamps zoom to MIN_ZOOM..MAX_ZOOM").
4. A comment on any non-obvious selector or middleware choice explaining why it is used.

## Editor State

- SVG document.
- Selected objects.
- Layers.
- Active tool.
- Zoom.
- History.
- Editor settings.

## Local Component State

Keep the following local unless multiple components genuinely need them:

- Open menus.
- Temporary field values.
- Hover state.
- Drag handles.
- Temporary pointer interactions.

## Server State

Conversion jobs, uploaded assets, history, and integrations should remain server-owned data.

Avoid unnecessary duplication between Zustand stores and the backend.

Do not put large file buffers or browser-specific objects into Zustand stores. Keep `File` objects and object URLs in component refs or a module-level map keyed by ID, and store only the ID and metadata.

---

# 12. API Design

Use versioned APIs under `/api/v1`. Every endpoint except `/api/auth/*` requires a session and only ever touches the caller's own data; another user's ID behaves exactly like a missing one (404). Errors use `{ "error": { "code", "message" } }`.

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| `*` | `/api/auth/*` | Sign-up, sign-in, sign-out, session (Better Auth) |
| `POST` | `/api/v1/uploads` | Upload one file (multipart `file`). Raster images wait for options; SVG/PDF/EPS/AI are queued for import immediately |
| `POST` | `/api/v1/conversions` | Queue a conversion `{ conversionId, options? }` (options required for raster images) |
| `GET` | `/api/v1/conversions/[id]` | Conversion status and metadata |
| `DELETE` | `/api/v1/conversions/[id]` | Delete a conversion and its files (not while queued or running) |
| `POST` | `/api/v1/conversions/[id]/cancel` | Cancel a queued or running conversion |
| `GET` | `/api/v1/conversions/[id]/result` | Download the SVG (`?disposition=inline` to view) |
| `GET` | `/api/v1/conversions/[id]/original` | The stored original, for before/after comparison |
| `POST` | `/api/v1/exports` | Export a conversion or editor markup as SVG, minified SVG or PNG |
| `GET` / `POST` / `DELETE` | `/api/v1/integrations/figma` | Figma connection status / connect with a personal access token / disconnect |
| `POST` | `/api/v1/integrations/figma/import` | Import frames from a Figma file or frame link |

Uploads, conversions, exports and Figma imports are rate-limited per user (`RATE_LIMITS`); a user may have at most `JOB_LIMITS.maxConcurrentJobsPerUser` jobs queued or running.
