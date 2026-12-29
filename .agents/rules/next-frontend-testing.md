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

# next-frontend — Testing Rules

These rules enforce test layer selection, file placement, container vs. host execution, and mock boundaries in `next-frontend/`. For detailed per-artifact recipes, load `.agents/skills/testing-guide-next-frontend/SKILL.md`; for MSW handler authoring, see `next-frontend-msw-mocks.md`.

## Suffix & Placement Contract

Always use the hyphenated suffixes below (never `*.test.ts`, `*.integration.spec.ts`, or `*.e2e.spec.ts`):

- **`*.spec.ts` / `*.spec.tsx` (Vitest — container):** pure unit tests with **zero external I/O**, placed in colocated `__tests__/` (`lib/**/__tests__/`, `hooks/__tests__/`, `components/**/__tests__/`).
- **`*.integration-spec.ts` / `*.integration-spec.tsx` (Vitest + MSW — container):** BFF Route Handlers invoked directly as functions (`app/api/**/__tests__/*.integration-spec.ts`) or composed Client Component / synchronous page flows (`components/<feature>/__tests__/*.integration-spec.tsx`) with `msw/node` intercepting HTTP.
- **`tests/*.e2e-spec.ts` (Playwright — host vs `http://localhost:3001`):** full browser journeys across running services, covering `async` RSCs, `<Suspense>` streaming, `"use cache"`, cookies, and multi-route navigation against a production build (`npm run build` + `npm run start`).

## Forbidden Patterns

- **Never open real network connections in Vitest** — `msw/node` (`onUnhandledRequest: "error"`) must intercept every HTTP request; use Playwright (`tests/*.e2e-spec.ts`) when testing against a live running app.
- **Never stub `globalThis.fetch` with `vi.fn()` or `vi.mock`** — use `nestHttp` / `bffHttp` MSW handlers so URL, method, headers, and OpenAPI body schemas are verified.
- **Never render `async` Server Components in Vitest** — extract pure helpers to `lib/` for unit tests and test `async` RSC pages in Playwright.
- **Never mock owned UI primitives or configured libraries** (`components/ui/*`, `components/icons/*`, `cn()`, `cva`, `radix-ui`, `next/image`, `next/link`).
- **Never assert Tailwind class strings (`toHaveClass("bg-primary")`)** — assert user-observable semantics (`getByRole`, `getByLabelText`, `aria-invalid`, `aria-describedby`, `role="alert"`, `disabled`).
- **Account for `<Activity mode="hidden">` in Playwright:** under `cacheComponents: true`, prior routes remain mounted hidden in the DOM; use visibility-aware locators (`page.getByRole(...)` or `.filter({ visible: true })`) and `waitForURL`.
