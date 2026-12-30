---
trigger: glob
globs: "next-frontend/**/__tests__/**, next-frontend/tests/**, next-frontend/**/*.spec.ts, next-frontend/**/*.spec.tsx, next-frontend/**/*.integration-spec.ts, next-frontend/**/*.integration-spec.tsx, next-frontend/**/*.e2e-spec.ts"
paths:
  - "next-frontend/**/__tests__/**"
  - "next-frontend/tests/**"
  - "next-frontend/**/*.spec.ts"
  - "next-frontend/**/*.spec.tsx"
  - "next-frontend/**/*.integration-spec.ts"
  - "next-frontend/**/*.integration-spec.tsx"
  - "next-frontend/**/*.e2e-spec.ts"
description: "Test layer routing (*.spec vs *.integration-spec vs *.e2e-spec), file placement, and forbidden network/mocking patterns"
---

# next-frontend — Testing Implementation Rules

> Test layer selection, hyphenated suffixes (`*.spec.ts(x)`, `*.integration-spec.ts(x)`, `*.e2e-spec.ts`), directory placement, and CLI execution are pre-creation decisions covered in `next-frontend/AGENTS.md`. The rules below apply when authoring test files. For detailed per-artifact recipes, load `.agents/skills/testing-guide-next-frontend/SKILL.md`; for MSW handler authoring, see `next-frontend-msw-mocks.md`.

## Authoring Rules by Layer

- **Unit (`*.spec.ts(x)` in colocated `__tests__/`):** pure logic or isolated UI primitives with **zero external I/O**. Load `.env*` outside Next.js via `@next/env` (`loadEnvConfig`; `.env.local` is skipped automatically when `NODE_ENV=test`).
- **Component & Page Integration (`*.integration-spec.tsx` in colocated `__tests__/`):** drive interactions with `@testing-library/user-event` and assert via accessible semantics (`getByRole`, `getByLabelText`, `aria-invalid`, `role="alert"`) — never internal component state. Vitest cannot render `async` RSCs or run the App Router navigation runtime (`onNavigate`, `useLinkStatus`): test synchronous pages/components and extracted presentational subcomponents in Vitest (mocking `next/navigation` explicitly), and cover `async` RSC streaming and navigation in Playwright.
- **BFF Route Handler Integration (`app/api/**/__tests__/*.integration-spec.ts`):** invoke exported HTTP verb functions (`GET`, `POST`, `PATCH`, `DELETE`) directly with `Request` / `NextRequest` (plus `{ params: Promise.resolve({ ... }) }` for dynamic `RouteContext<"/...">`) and `msw/node` intercepting upstream calls. Add `// @vitest-environment node` at the top of the file if the global Vitest environment is `jsdom`.
- **Browser E2E (`tests/*.e2e-spec.ts` via Playwright on host vs `http://localhost:3001`):** set `baseURL: "http://localhost:3001"` (`page.goto("/...")`) against a production build (`npm run build` + `npm run start`), covering `async` RSCs, `<Suspense>`, `"use cache"`, cookies, and multi-route navigation.

## Forbidden Patterns

- **Never open real network connections in Vitest** — `msw/node` (`onUnhandledRequest: "error"`) must intercept every HTTP request; use Playwright (`tests/*.e2e-spec.ts`) when testing against a live running app.
- **Never stub `globalThis.fetch` with `vi.fn()` or `vi.mock`** — use `nestHttp` / `bffHttp` MSW handlers so URL, method, headers, and OpenAPI body schemas are verified.
- **Never render `async` Server Components in Vitest** — extract pure helpers to `lib/` for unit tests and test `async` RSC pages in Playwright.
- **Never mock owned UI primitives or configured libraries** (`components/ui/*`, `components/icons/*`, `cn()`, `cva`, `radix-ui`, `next/image`, `next/link`).
- **Never assert Tailwind class strings (`toHaveClass("bg-primary")`)** — assert user-observable semantics (`getByRole`, `getByLabelText`, `aria-invalid`, `aria-describedby`, `role="alert"`, `disabled`).
- **Account for `<Activity mode="hidden">` in Playwright:** under `cacheComponents: true`, prior routes remain mounted hidden in the DOM; use visibility-aware locators (`page.getByRole(...)` or `.filter({ visible: true })`) and `waitForURL` before asserting shared landmarks.
