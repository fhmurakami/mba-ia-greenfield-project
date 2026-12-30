---
name: testing-guide-next-frontend
description: >
  Testing guide for next-frontend. Reference this skill when planning features,
  implementing code, creating tests, or reviewing changes in next-frontend.
  Covers what to test, at which layer, and how to set up each test —
  organized by artifact type.
  Triggers on: planning next-frontend features, implementing next-frontend features,
  writing tests for next-frontend, reviewing next-frontend code, reviewing next-frontend tests,
  what should I test in next-frontend, how to test next-frontend, next-frontend test guide.
---

## 0. Purpose

This guide helps you decide **what to test**, at **which layer**, and **how to set up tests** for each type of artifact in `next-frontend`. When working on a specific artifact type (page, layout, client component, feature component, UI primitive, icon, utility, hook, route handler, or future Next.js artifact), read the corresponding file in `artifacts/` for the complete recipe. Supporting references (MSW & external system strategies, mock health rules, file conventions, gotchas) live in `references/`.

The contract aligns with `next-frontend/AGENTS.md`:

- **Vitest** (inside the `next-frontend` container) runs unit (`*.spec.ts(x)`) and component/page/BFF integration (`*.integration-spec.ts(x)`) suites in colocated `__tests__/` folders.
- **Playwright** (on the host against `http://localhost:3001`) runs browser end-to-end suites (`tests/*.e2e-spec.ts`).
- **MSW (`msw/node`)** is the single sanctioned HTTP fake in Vitest (`mocks/handlers.ts` + `mocks/server.ts`, typed against `lib/api/schema.d.ts`). **No** Vitest test may open a real network connection to `nestjs-api` or stub `globalThis.fetch` manually.

> **Bootstrap status:** Vitest (`vitest.config.mts` + `vitest.setup.ts`), Testing Library, `jsdom`, `@next/env`, and schema-driven MSW (`msw/node` + `openapi-msw` under `mocks/`, `npm test` / `npm run test:watch` / `npm run test:cov`) are **wired**. Playwright (`@playwright/test`, `playwright.config.ts`, `npm run test:e2e`) remains pending its dedicated E2E bootstrap task — never install Playwright ad hoc outside that task.

## 1. Testability Foundations

These principles bridge universal layered-testing fundamentals to the Next.js 16.5 / React 19.3 / Tailwind CSS v4 architecture of `next-frontend`:

- **The HTTP/server boundary is the architectural boundary in App Router.** Pages and layouts are React Server Components (RSCs) by default; BFF Route Handlers (`app/api/**/route.ts`) run on the server and call `nestjs-api` via `fetch`. Intercepting `fetch` with `msw/node` (`onUnhandledRequest: "error"`) in Vitest or driving the running app in Playwright are the only two sanctioned network strategies — never `vi.fn()` global `fetch`, and never hit `nestjs-api` from Vitest.
- **Async Server Components and App Router navigation runtime are Playwright-only.** React 19 + Vitest/`jsdom` cannot render `async function Page()` or execute the App Router navigation runtime (`onNavigate`, `useLinkStatus`, `<Suspense>` streaming, `"use cache"`). Test synchronous Client/Server components and extracted helpers in Vitest (mocking `next/navigation` explicitly), and verify `async` RSCs, streaming, and multi-route navigation in Playwright.
- **`cacheComponents: true` keeps visited routes mounted in `<Activity mode="hidden">`.** `next.config.ts` enables `cacheComponents` and `partialPrefetching`. During client navigation, Next.js hides up to 3 previous routes (`display: none`) instead of unmounting them: React runs effect cleanups on hide and re-runs effects on show, while preserving form/DOM state. Hooks and media/transient UI (`<video>`, dialogs, dropdowns) must test effect cleanup, and Playwright tests must use visibility-aware locators (`getByRole` or `.filter({ visible: true })`).
- **Mock across module boundaries, never within the component tree.** When testing a feature form or page composition, render real owned UI primitives (`<Button>`, `<TextField>`, `<FormLabel>`, `<BrandLogo>`, `<AuthFooter>`) and icons. Only mock `next/navigation`, `next/headers` (`cookies()`, `headers()`), external side effects (analytics), and HTTP via MSW.
- **Configured framework & styling libraries stay real in tests.** Never mock `next/image`, `next/link`, `next/font`, `cva`, unified `radix-ui`, or `cn()` (`createCn` from `"cn/config"` in `lib/utils.ts`). Mocking configured libraries hides broken `href`/`alt` contracts, Radix `Slot` (`asChild`) accessibility wiring, and custom `@theme inline` class-merge conflicts.
- **Vitest + MSW and Playwright answer complementary questions.** Vitest + MSW proves BFF transformation, cookie handling, `ErrorResponseDto` mapping, and client interaction branches offline. Playwright proves the production build (`next build && next start`) works in a real browser across RSC boundaries and running services. Neither substitutes the other.
- **Tailwind class strings are not observable behavior.** Asserting `toHaveClass("bg-primary")` is a mirror test that copies `cva` strings. Assert user-observable semantics: ARIA roles, accessible names/labels, `aria-invalid`, `aria-describedby`, `aria-busy`, `role="alert"`, `disabled`, and `data-slot` / `data-loading` attributes when contract-meaningful.

## 2. Testing Criteria

### Worth testing

- **BFF Route Handlers (`app/api/**/route.ts`)** — status codes, request validation, `cookies()` forwarding/`Set-Cookie` emission, `nestjs-api` URL/method/body contract, and `ErrorResponseDto` mapping via MSW (`*.integration-spec.ts`).
- **Interactive Client Components (`"use client"`)** — validation branches, controlled form submission, field error clearing, `isSubmitting`/disabled transitions, accessible error announcements (`aria-invalid`, `role="alert"`), and `<Activity>` cleanup (`*.spec.tsx` and/or `*.integration-spec.tsx` with MSW).
- **UI primitives with custom behavioral/a11y branching** — conditional accessibility wiring (e.g., error vs supporting text `aria-describedby`/`role="alert"`, `loading` + `asChild` `aria-busy`/`aria-disabled`/`tabIndex`), testing behavior only rather than CSS classes (`*.spec.tsx`).
- **Custom React hooks (`hooks/use-*.ts`)** — state machines, async upload/playback transitions, debouncing, timers, and `useEffect`/`useLayoutEffect` cleanup (`*.spec.ts(x)` with `renderHook`).
- **`lib/` utilities, API error normalizers & env config with branching or custom lib contracts** — formatters, `ErrorResponseDto` normalizers (`string | string[]` messages), fail-fast env config validation (`lib/config.ts`), and custom `@theme inline` conflict-merging rules in `createCn` (`*.spec.ts`, plus `*.integration-spec.ts` with MSW when an API client crosses `fetch`).
- **Request interception (`proxy.ts`) & Server Actions (`"use server"`)** — auth redirect/rewrite branches (`NextRequest` → `NextResponse`) and server mutation/validation contracts with MSW + Playwright verification.
- **Critical user journeys & access control** — login, registration, email confirmation, password reset, large video upload, streaming playback, and social interactions in Playwright (`tests/*.e2e-spec.ts`).

### NOT worth testing

- **Stateless styling UI primitives (`components/ui/*`)** — pure `cva` + prop-forwarding wrappers (e.g., `<Card>`, `<AuthFooter>`); covered transitively by consumers.
- **Custom SVG icon components (`components/icons/*.tsx`)** — static `<svg>` geometry with `currentColor` and `aria-hidden="true"`; unit tests would be mirror tests.
- **Thin static/synchronous RSC pages and root layouts** — static wrappers without branching (e.g., starter `app/page.tsx`, font/body shell `app/layout.tsx`, thin `<main><LoginForm /></main>` wrappers) outside E2E journeys.
- **Generated OpenAPI types (`lib/api/schema.d.ts`)** — verified at compile time by `npm run typecheck`, never runtime unit tests.
- **Tailwind CSS class strings & static `metadata` exports** — mirror tests of implementation strings or Next.js framework guarantees (verify SEO tags in Playwright only when contract-critical).
- **Exhaustive validation-rule repetition across layers** — cover detailed field branches in unit tests; use one integration/E2E wiring check per endpoint rather than re-testing every permutation in Playwright.

## 3. Feature Implementation Checklist

When implementing or reviewing a feature in `next-frontend`, walk every row below for created or modified artifacts:

| Artifact created or modified | Required tests | Guide |
| --- | --- | --- |
| **Page** — sync RSC, static (not a critical flow) | None (skip isolated unit test) | `artifacts/pages.md` |
| **Page** — sync RSC composing interactive client UI | Test client child (`*.spec.tsx`) + Page Integration (`*.integration-spec.tsx`) and/or `tests/*.e2e-spec.ts` | `artifacts/pages.md` |
| **Page** — `async` RSC (`await fetch`, `<Suspense>`, `"use cache"`) | `tests/*.e2e-spec.ts` only — Vitest cannot render `async` RSCs | `artifacts/pages.md` |
| **Layout** (`app/**/layout.tsx`) | None if static shell; `tests/*.e2e-spec.ts` when it adds auth gates or conditional chrome | `artifacts/layouts.md` |
| **Client component** (`"use client"`, callbacks/props only) | `*.spec.tsx` (RTL + `userEvent`, mock `next/navigation` if used) | `artifacts/client-components.md` |
| **Client component** (`"use client"`, orchestrates `fetch`/BFF) | `*.integration-spec.tsx` (RTL + `userEvent` + MSW) + E2E for critical flows | `artifacts/client-components.md` |
| **Feature component** (`components/<feature>/*.tsx`, server, stateless) | Skip unit — covered transitively via consumers / E2E | `artifacts/feature-components.md` |
| **UI primitive** (`components/ui/*.tsx`) | Skip stock `cva` wrappers; `*.spec.tsx` only for custom behavioral/a11y branching | `artifacts/ui-primitives.md` |
| **Custom SVG icon** (`components/icons/*.tsx`) | None | `artifacts/icons.md` |
| **Utility / config / API helper** (`lib/**/*.ts`) | `*.spec.ts` for branching/configured-lib contracts; `*.integration-spec.ts` (MSW) if it calls `fetch` | `artifacts/utilities.md` |
| **Custom hook** (`hooks/*.ts`) | `*.spec.ts(x)` via `renderHook` (+ MSW if hook fetches) | `artifacts/hooks.md` |
| **BFF Route Handler** (`app/api/**/route.ts`) | `*.integration-spec.ts` with `msw/node` (`@vitest-environment node`) + `*.spec.ts` if pure helper extracted | `artifacts/route-handlers.md` |
| **Future types** (`proxy.ts`, Server Actions, `error.tsx`, `loading.tsx`, `not-found.tsx`) | Depends on artifact — see proactive recipes | `artifacts/future-types.md` |

**How to use:** For every touched artifact, open its guide in `artifacts/` and follow the setup template. Finish with the sequential Definition of Done in `next-frontend/AGENTS.md` (`npx --no-install next typegen`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm test` in container, and `npm run test:e2e` on host).

## 4. Artifact Type Testing Guide

| Artifact Type | Pattern | Test Layer(s) | Guide |
| --- | --- | --- | --- |
| Pages | `app/**/page.tsx` | E2E for `async`/critical flows; Page Integration for sync compositions; skip static | `artifacts/pages.md` |
| Layouts | `app/**/layout.tsx` | E2E only (when logic/auth-bearing); skip static root shell | `artifacts/layouts.md` |
| Client components | Files with `"use client"` directive | Unit (`*.spec.tsx`) and/or Integration with MSW (`*.integration-spec.tsx`) | `artifacts/client-components.md` |
| Feature components | `components/<feature>/*.tsx` (server, stateless) | Skip — covered via consumers & E2E | `artifacts/feature-components.md` |
| UI primitives | `components/ui/*.tsx` | Skip stock `cva` wrappers; Unit (`*.spec.tsx`) only for custom a11y/state branching | `artifacts/ui-primitives.md` |
| Icons | `components/icons/*.tsx` | None | `artifacts/icons.md` |
| Utilities & API helpers | `lib/**/*.ts` | Unit (`*.spec.ts`) for branching/configured libs; Integration (`*.integration-spec.ts`) for HTTP | `artifacts/utilities.md` |
| Custom hooks | `hooks/*.ts` (or `use-*.ts`) | Unit (`*.spec.ts(x)`) with `renderHook` (+ MSW when fetching) | `artifacts/hooks.md` |
| Route handlers (BFF) | `app/api/**/route.ts` | BFF Integration (`*.integration-spec.ts` with `msw/node`) + Unit for pure helpers | `artifacts/route-handlers.md` |
| Future types | `proxy.ts`, `"use server"`, `error.tsx`, `loading.tsx`, `not-found.tsx`, `metadata` | Unit / Integration / E2E per type | `artifacts/future-types.md` |

## 5. Anti-patterns — Do NOT Do This

- ❌ **Open real network connections to `nestjs-api` from Vitest** — every HTTP call in Vitest must be intercepted by `msw/node` (`onUnhandledRequest: "error"`; see `references/external-systems.md`).
- ❌ **Stub `globalThis.fetch` with `vi.fn()` or `vi.mock` in BFF/API tests** — bypasses URL, method, header, and body contract verification that MSW enforces (see `artifacts/route-handlers.md`).
- ❌ **Render `async` Server Components in Vitest** — unsupported in React 19 + Vitest/`jsdom`; extract pure logic to `lib/` and test the async page in Playwright (see `artifacts/pages.md`, `references/gotchas.md`).
- ❌ **Mock owned UI primitives or configured libs** (`components/ui/*`, `components/icons/*`, `cn()`, `cva`, `radix-ui`, `next/image`, `next/link`) — hides real composition, `Slot`, and `@theme inline` merge bugs (see `references/mock-health-rules.md`).
- ❌ **Write Tailwind class-string mirror tests** (`toHaveClass("bg-primary")`) or unit-test static `cva` wrappers / SVG icons — assert accessible roles, labels, and ARIA states instead (§1, `artifacts/ui-primitives.md`, `artifacts/icons.md`).
- ❌ **Use dot-separated suffixes (`*.test.ts`, `*.integration.spec.ts`, `*.e2e.spec.ts`)** — always use `*.spec.ts(x)`, hyphenated `*.integration-spec.ts(x)`, and `tests/*.e2e-spec.ts` (see `references/file-conventions.md`).
- ❌ **Run `vitest`, `npm`, or `tsc` on the host, or run Playwright inside `next-frontend` container** — run Vitest/build/lint/typecheck inside the container (`exec -T next-frontend`) and Playwright on the host against `http://localhost:3001` (see `references/file-conventions.md`).
- ❌ **Use visibility-blind Playwright locators (`page.getByLabel(...).fill(...)`) across multi-route flows** — `cacheComponents: true` keeps prior pages hidden in `<Activity mode="hidden">`; prefer `page.getByRole(...)` or append `.filter({ visible: true })` (see `references/gotchas.md`).
- ❌ **Run Playwright against `next dev`** — drive a production build (`npm run build` + `npm run start`) so Cache Components/PPR shells match production (`references/file-conventions.md`).
- ❌ **Omit MSW server lifecycle hooks (`listen` / `resetHandlers` / `close`) or hardcode `http://localhost:3000` in BFF tests** — leaks handlers across tests and drifts from `API_URL` (`references/external-systems.md`, `references/gotchas.md`).
- ❌ **Create `middleware.ts` in Next.js 16.5** — deprecated in Next.js 16 in favor of `proxy.ts` (`export function proxy(request: NextRequest)`; see `artifacts/future-types.md`).

## 6. E2E Terminology Note

In `next-frontend`, **E2E (`tests/*.e2e-spec.ts`)** means **full browser end-to-end testing via Playwright** — real browser engines on the host navigating `http://localhost:3001`, interacting with accessible controls, and exercising RSC streaming, `<Activity>` state preservation, and cookies. Unlike `nestjs-project` (where "E2E" means supertest HTTP-layer tests), Next.js BFF Route Handlers are NOT tested via supertest over a port; they are invoked directly as functions (`GET`, `POST`, …) with `Request`/`NextRequest` and `msw/node` in the **`*.integration-spec.ts`** layer.

## 7. References

| Topic | File |
| --- | --- |
| NestJS API, Object Storage & browser API strategies; MSW setup | `references/external-systems.md` |
| Mock health rules & boundary principle (what to mock vs keep real) | `references/mock-health-rules.md` |
| File naming (`*.spec`, `*.integration-spec`, `*.e2e-spec`), layout, commands, coverage | `references/file-conventions.md` |
| Stack-specific gotchas (Next.js 16 `<Activity>`, async RSC, Radix `jsdom`, MSW, Node 25) | `references/gotchas.md` |

## 8. How to Use This Guide

This guide is organized as a lazy-loaded multi-file skill:

- **This file (`SKILL.md`)** — always loaded. Holds core testability foundations, criteria, checklist, quick reference, and anti-patterns.
- **`artifacts/`** — one file per artifact type. Read only the guide matching the artifact you are planning, implementing, testing, or reviewing.
- **`references/`** — cross-cutting setup and troubleshooting details (MSW wiring, mock boundaries, file/command conventions, stack pitfalls).

Workflow for any `next-frontend` task:

1. Check §3 (Feature Implementation Checklist) to identify which artifacts require unit, integration, or E2E coverage.
2. Read the matching `artifacts/*.md` guide(s) and adapt their reusable templates.
3. Consult `references/*.md` when configuring MSW handlers, mocking Next.js runtime hooks, or diagnosing Next.js 16 / React 19 / Radix `jsdom` issues.
4. Run the sequential verification gates from `next-frontend/AGENTS.md` before declaring completion.
