# VectorForge

Image-to-SVG converter and vector editor built with Next.js (App Router), TypeScript, Tailwind CSS and Zustand.

The product specification and coding rules live in [`Claude.md`](./Claude.md). Read it before making changes.

## Requirements

- Node.js 24
- MongoDB (local install, or the `mongo` profile in `docker-compose.yml`)
- Docker (for Redis)

## Setup

```bash
npm install
cp .env.example .env.local   # then edit values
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

Open http://localhost:3000.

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
src/types        shared domain types
tests/           unit, integration and e2e tests
```
