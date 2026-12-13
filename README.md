# VectorForge

Image-to-SVG converter and vector editor built with Next.js (App Router), TypeScript, Tailwind CSS and Zustand.

The product specification and coding rules live in [`Claude.md`](./Claude.md). Read it before making changes.

## Requirements

- Node.js 24
- MongoDB (local install, or the `mongo` profile in `docker-compose.yml`)
- Docker (for Redis, and optionally the worker, S3 storage and the full stack)

## Setup

```bash
npm install
cp .env.example .env.local   # then set BETTER_AUTH_SECRET and SECRETS_ENCRYPTION_KEY
npx playwright install chromium   # once, for e2e tests
npm run services:up               # start Redis in Docker
npm run dev                       # web app
npm run worker                    # conversion worker, in a second terminal
```

PDF, EPS and AI import needs Inkscape and Ghostscript. The easiest way is the
containerised worker, which handles every format:

```bash
docker compose --profile worker up -d --build
```

The host worker (`npm run worker`) detects whether Inkscape is installed and
leaves document imports to a capable worker if it is not.

Open http://localhost:3000 and create an account. All conversions are private to
the account that created them.

### Optional

- **Figma import:** set `SECRETS_ENCRYPTION_KEY`, then connect a Figma personal
  access token under Settings and use “Import from Figma” on Convert.
- **S3 storage:** set `STORAGE_DRIVER=s3` and the `S3_*` variables (see
  `.env.example`). For local testing: `docker compose --profile s3 up -d`, then
  `npm run storage:create-bucket`.

### Production-like stack in Docker

```bash
BETTER_AUTH_SECRET=... docker compose --profile app up -d --build
```

Runs the web app on http://localhost:3001 and the worker (with Inkscape),
both hardened (non-root, read-only filesystem, no capabilities).

## Scripts

| Command             | Purpose                          |
| ------------------- | -------------------------------- |
| `npm run dev`       | Start the dev server             |
| `npm run build`     | Production build                 |
| `npm run lint`      | ESLint                           |
| `npm run typecheck` | TypeScript check without emit    |
| `npm test`          | Unit tests (Vitest)              |
| `npm run test:e2e`  | End-to-end tests (Playwright)    |
| `npm run worker`    | Run the conversion worker        |
| `npm run worker:dev` | Worker with restart on change   |
| `npm run services:up` / `services:down` | Start / stop Docker services |
| `npm run cleanup`   | Remove expired conversions and orphaned files (`-- --dry-run` to preview) |
| `npm run storage:create-bucket` | Create the S3 bucket for `STORAGE_DRIVER=s3` |
| `npm run docs:screenshots` | Capture UI screenshots into `docs/screenshots/` (app and worker must be running) |
| `npm run docs:pdf` | Capture screenshots, then build `docs/VectorForge-Technical-Overview.pdf` |
| `npm run docs:pdf:build` | Rebuild the PDF from the existing screenshots |

## Layout

```text
src/app          routes, layouts, route handlers
src/components   shared UI components
src/features     feature-specific UI and hooks
src/lib          code shared by client and server (config, validation)
src/server       server-only code (database, storage, conversion engines)
src/store        global Zustand stores
src/workers      background worker entry points
docs/PHASES.md   delivery plan and status
docs/overview    source of the technical overview PDF
src/types        shared domain types
tests/           unit, integration and e2e tests
```
