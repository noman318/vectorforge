# VectorForge

Image-to-SVG converter and vector editor built with Next.js (App Router), TypeScript, Tailwind CSS and Zustand.

The product specification and coding rules live in [`Claude.md`](./Claude.md). Read it before making changes.

## Requirements

- Node.js 24
- MongoDB and Redis (needed from Phase 1 onwards)

## Setup

```bash
npm install
cp .env.example .env.local   # then edit values
npx playwright install chromium   # once, for e2e tests
npm run dev
```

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

## Layout

```text
src/app          routes, layouts, route handlers
src/components   shared UI components
src/features     feature-specific UI and hooks
src/lib          code shared by client and server (config, validation)
src/server       server-only code (database, storage, conversion engines)
src/store        global Zustand stores
src/types        shared domain types
tests/           unit, integration and e2e tests
```
