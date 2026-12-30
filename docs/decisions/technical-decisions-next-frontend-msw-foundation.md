---
scope_type: ad-hoc
related_phases: []
status: decided
date: 2026-12-29
scope_description: "Vitest + MSW foundation architecture for next-frontend (vitest@4.1.12 + msw@2.15.0 + openapi-msw@2.1.1): runtime targets, dual-environment (node vs jsdom) env/URL/fetch binding contract, baseline OpenAPI handler & auth-guard policy, domain fixture/error/fault organization (with opt-in locally-seeded faker for future bulk collections), and Vitest + MSW server lifecycle & concurrency contract."
---

# Technical Decisions — Frontend Vitest & MSW Foundation Architecture (Next.js)

_Subprojects in scope:_

- `next-frontend/` — Next.js `16.5.0` (`react@19.3.1`, `cacheComponents: true`, `openapi-typescript@7.13.0`, `openapi-fetch@0.17.0`, `@t3-oss/env-nextjs@0.13.11`, `msw@2.15.0`, `openapi-msw@2.1.1`, `vitest@4.1.12`, `jsdom@29.1.1`) frontend; owns the `mocks/` architecture, client/mock dual-environment (`node` vs `jsdom`) compatibility contract, baseline OpenAPI handlers, deterministic fixtures/error builders, and Vitest + MSW setup/lifecycle wiring (`vitest.config.mts` + `vitest.setup.ts`, `TD-01` through `TD-05`), while keeping `@playwright/test` (`playwright.config.ts` / `test:e2e`) scoped to its dedicated E2E runner-bootstrap task.
- `nestjs-project/` — Out of scope; upstream NestJS OpenAPI 3.0 contract (`nestjs-project/openapi.json`, synced locally to `next-frontend/openapi.json`) and `ErrorResponseDto` (`auth-backend/TD-07`) are consumed read-only with no backend changes or open backend decisions in this document.

---

## TD-01: MSW Runtime Targets & Local Dev / Browser Mocking Scope

**Scope:** Frontend

**Trigger:** Need to decide whether `next-frontend`'s MSW foundation targets only `msw/node` for offline integration testing or also wires `msw/browser` (`public/mockServiceWorker.js`) and/or Next.js `instrumentation.ts` for offline `next dev` browser prototyping.

**Context:** Inherited `next-frontend-openapi-typing/TD-05` locked `openapi-msw` (`createOpenApiHttp`) over `msw/node` for Vitest, and `next-frontend-config-base/TD-05` locked a minimal env baseline (`API_URL` server-only, zero extra `NEXT_PUBLIC_*` toggles). In Next.js 16.5 App Router, `msw/browser` Service Workers can only intercept browser-originated `/api/*` fetches from Client Components — Server Components and BFF Route Handlers execute in Node.js and would additionally require starting `msw/node` inside `instrumentation.ts`. Meanwhile, `testing-guide-next-frontend` assigns Playwright E2E to run against the real `nestjs-api` stack (using `page.route(...)` only for isolated browser fault injection).

**Options:**

### Option A: `msw/node` only (offline automated tests; zero browser Service Worker or dev-server hooks)

- Scope `next-frontend/mocks/` strictly to Node interception (`setupServer` from `msw/node`) consumed by offline Vitest BFF (`@vitest-environment node`) and Component/Page (`jsdom`) integration suites. Local `next dev` and Playwright E2E run against the real `nestjs-api` container (with `page.route(...)` reserved for isolated E2E browser fault checks).
- **Pros:** Zero committed `public/mockServiceWorker.js` artifact to regenerate on `msw` upgrades; zero `NEXT_PUBLIC_API_MOCKING` env expansion or client hydration race before `worker.start()` resolves; zero risk of mock code entering Next.js dev/prod bundles; aligns 1:1 with `testing-guide-next-frontend` and `next-frontend-config-base/TD-05`.
- **Cons:** Developers cannot click through `next dev` in a real browser against mocked responses when the `nestjs-api` Docker stack is stopped.

### Option B: Dual `msw/node` + `msw/browser` + `instrumentation.ts` full-stack offline `next dev` mode

- Generate `public/mockServiceWorker.js` (`npx msw init public/`), add `mocks/browser.ts` (`setupWorker(...bffHandlers)`) dynamically imported in a root Client Component provider, and conditionally start `server.listen()` inside `instrumentation.ts` (`NEXT_RUNTIME === "nodejs"`) whenever a new `NEXT_PUBLIC_API_MOCKING=enabled` env flag is set.
- **Pros:** Enables full-stack offline UI development in `next dev` across both Node.js RSCs/BFF routes and browser Client Components before backend endpoints exist.
- **Cons:** Expands `lib/env.ts` / `.env.example` (`next-frontend-config-base/TD-05`), commits a version-coupled Service Worker script in `public/`, delays initial client hydration on `await worker.start()`, and risks subtle Next.js Turbopack/HMR duplicate listener registration in `instrumentation.ts`.

### Option C: `msw/node` + opt-in `msw/browser` client-only worker (without `instrumentation.ts`)

- Generate `public/mockServiceWorker.js` and `mocks/browser.ts` (`setupWorker(...bffHandlers)`) gated behind a client-side `NEXT_PUBLIC_API_MOCKING=enabled` dynamic import, leaving `instrumentation.ts` untouched so only browser `/api/*` calls are mocked in `next dev`.
- **Pros:** Simpler than Option B (avoids Node `instrumentation.ts` HMR hooks) while allowing interactive Client Component forms to be previewed in a browser against mocked `/api/*` responses.
- **Cons:** Produces a confusing half-mocked `next dev` runtime in App Router (Client Component `/api/*` calls hit MSW while `async` RSC `nestClient` calls still require a live `nestjs-api`), while still adding `public/mockServiceWorker.js` and a `NEXT_PUBLIC_*` toggle.

**Recommendation:** Option A (`msw/node` only for offline automated tests) — Preserves the minimal `lib/env.ts` contract (`next-frontend-config-base/TD-05`) and zero-bundle-leak production/dev surface without maintaining `public/mockServiceWorker.js` or a fragile `instrumentation.ts` dev hook, trading browser-only `next dev` offline prototyping for clean separation between Vitest+MSW offline tests and Playwright full-stack E2E.

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** msw

---

## TD-02: Dual-Environment (`node` vs `jsdom`) URL, Env Proxy & `fetch` Binding Contract

**Scope:** Frontend

**Trigger:** Need to eliminate three verified runtime crashes when sharing `mocks/http.ts`, `lib/env.ts` (`@t3-oss/env-nextjs`), and `lib/api/*-client.ts` (`openapi-fetch`) across `@vitest-environment node` and `jsdom`.

**Context:** Inspection of the installed packages reveals three concrete failure modes in the current skeleton: (1) `mocks/http.ts` reads `env.API_URL` from `@/lib/env`, where `@t3-oss/env-nextjs@0.13.11` sets `isServer = typeof window === "undefined"` and throws `Attempted to access a server-side environment variable on the client` whenever `mocks/server.ts` or `mocks/http.ts` is imported under `jsdom`; (2) `lib/api/bff-client.ts` sets `baseUrl: "/api"`, and `openapi-fetch@0.17.0` invokes `new Request("/api/...", init)` before `fetch()`, which crashes in `jsdom` because Node 25/Undici's `globalThis.Request` rejects origin-less relative URLs (`ERR_INVALID_URL`) while `@mswjs/interceptors` only resolves relative strings passed directly to `fetch(string)`; and (3) `openapi-fetch@0.17.0` destructures `fetch: baseFetch = globalThis.fetch` eagerly inside `createClient()`, so module-level singletons (`bffClient`) capture unpatched `fetch` before `beforeAll(() => server.listen())` runs and bypass MSW completely.

**Options:**

### Option A: Unified dual-env `mocks/http.ts` (`process.env.API_URL` fallback) + late-bound `fetch` & DOM-origin resolution in `lib/api/*-client.ts`

- Keep a single `mocks/http.ts` barrel exporting `TEST_API_URL = process.env.API_URL || "http://nestjs-api:3000"`, `nestHttp` (`baseUrl: TEST_API_URL`), and `bffHttp` (`baseUrl: "/api"`), removing the `@/lib/env` import from `mocks/http.ts` (and aligning `.agents/rules/next-frontend-msw-mocks.md`). In `lib/api/bff-client.ts` and `lib/api/nest-client.ts`, pass late-bound `fetch: (input) => globalThis.fetch(input)` to `createClient`, and resolve `bff-client`'s relative `/api` against `window.location.origin` (via `ClientOptions.Request` or origin helper when `http(s):` `location.origin` exists) so Undici `new Request(...)` in `jsdom` and MSW's `location.href`-resolved `bffHttp` match identically while real browsers stay same-origin.
- **Pros:** Fixes all three crashes at their root with zero global `vi.mock("@/lib/env")` or `jsdom` monkey-patching; keeps `@/lib/env`'s client-leak guard active against real `"use client"` bugs; preserves the single `mocks/http.ts` barrel from `next-frontend-openapi-typing/TD-05` and `.env.test` parity via `@next/env`.
- **Cons:** `mocks/http.ts` reads `process.env.API_URL` directly with a fallback instead of validating through `@/lib/env` (production `nest-client.ts` still validates `env.API_URL` strictly through `@/lib/env`).

### Option B: Split environment-specific MSW entrypoints (`mocks/node/*` vs `mocks/dom/*`) + `setupFiles` `globalThis.Request` shim

- Split `mocks/` into Node-only modules (`mocks/node/http.ts` importing `env.API_URL` from `@/lib/env`, `mocks/node/server.ts`) and DOM-safe modules (`mocks/dom/http.ts` exporting `bffHttp`, `mocks/dom/server.ts`), pair late-bound `fetch` in `lib/api/*-client.ts` with a `globalThis.Request` subclass shim in Vitest setup that resolves leading-`/` URLs against `window.location.href`, and load the matching MSW server per Vitest environment.
- **Pros:** Preserves `@/lib/env` Zod validation inside `nestHttp` and keeps `lib/api/bff-client.ts` passing raw `"/api/..."` strings to a polyfilled `globalThis.Request`.
- **Cons:** Breaks the `mocks/{http,handlers,server}.ts` file layout already established in `next-frontend-openapi-typing/TD-05` and `next-frontend/AGENTS.md`, requires dual Vitest setup files per environment, and mutates the global `Request` constructor during tests.

### Option C: Relax `isServer` in `lib/env.ts` when `NODE_ENV === "test"` + absolute `TEST_APP_URL` in `bffClient`

- Add `isServer: typeof window === "undefined" || process.env.NODE_ENV === "test"` in `lib/env.ts` so `mocks/http.ts` can keep reading `env.API_URL` in `jsdom`, pass late-bound `fetch` to `createClient`, and configure `bffClient` / `bffHttp` to use an explicit `http://localhost:3001/api` origin when `NODE_ENV === "test"`.
- **Pros:** Minimal diff in `mocks/http.ts` and avoids `window.location` inspection in `bff-client.ts`.
- **Cons:** Disables `@t3-oss/env-nextjs`'s client-access runtime guard across the entire Vitest suite (masking accidental `env.API_URL` imports in `"use client"` components) and introduces `NODE_ENV === "test"` branching into production `lib/env.ts` and `lib/api/bff-client.ts`.

**Recommendation:** Option A (Unified dual-env `mocks/http.ts` reading `process.env.API_URL || "http://nestjs-api:3000"` + late-bound `globalThis.fetch` and DOM-origin resolution in `lib/api/*-client.ts`) — Eliminates all three `jsdom`/`node` crashes while keeping `lib/env.ts`'s client-access protection intact, preserving the `mocks/http.ts` barrel from `next-frontend-openapi-typing/TD-05`, and guaranteeing `bffClient` singletons never bypass `server.listen()`.

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** openapi-msw, openapi-fetch

---

## TD-03: Baseline Default Handlers Policy, Initial OpenAPI Coverage & Protected-Endpoint Auth Guard

**Scope:** Frontend

**Trigger:** Need to decide what `mocks/handlers.ts` registers globally in `setupServer(...handlers)` by default, whether baseline handlers cover all currently synced `openapi.json` endpoints (`/` + 9 `/auth/*` routes) immediately, and whether protected upstream mocks enforce `Authorization: Bearer` headers by default.

**Context:** Depends on TD-02. `next-frontend/lib/api/schema.d.ts` already contains 10 upstream operations (`GET /` plus 9 `/auth/*` endpoints from `phase-02-auth-backend`, two of which — `GET /auth/me` and `POST /auth/logout` — require Bearer JWT auth and define `401 ErrorResponseDto` responses), whereas `mocks/handlers.ts` currently mocks only `GET /` and `BffPaths` is empty (`Record<string, never>`). The baseline registration policy governs the trade-off between ergonomics/compile-time drift coverage across all synced endpoints and `onUnhandledRequest: "error"` strictness against unintended requests.

**Options:**

### Option A: Global happy-path baseline for all synced `openapi.json` & `BffPaths` endpoints + Bearer-header guard on protected upstream routes

- Populate baseline `nestHandlers` for all currently synced `openapi.json` endpoints (`GET /` and the 9 `/auth/*` operations, expanding in lockstep as `openapi.json` and `BffPaths` grow) and register them in `setupServer(...handlers)`. Public endpoints return deterministic `200`/`201`/`204` responses by default, while Bearer-protected upstream endpoints (`GET /auth/me`, `POST /auth/logout`, and future protected routes) validate `Authorization: Bearer <token>` via a shared guard helper and return `401 ErrorResponseDto` when missing; tests override error/edge branches via `server.use(...)`.
- **Pros:** `npm run typecheck` continuously verifies every synced OpenAPI operation's mock payload against `schema.d.ts` drift; BFF Route Handler tests automatically catch forgotten `getAuthenticatedNestClient()` token forwarding; composed UI tests don't repeat ambient happy-path boilerplate; matches `testing-guide-next-frontend/references/external-systems.md`.
- **Cons:** An unintended request to an already-registered public endpoint receives its happy-path default response instead of throwing an unhandled-request error unless the spec overrides or asserts on that endpoint.

### Option B: Empty global `setupServer()` by default + opt-in exported handler presets per test

- Author typed happy-path handler factories/arrays for all synced `openapi.json` and `BffPaths` operations inside `mocks/handlers/*` (so `tsc --noEmit` still checks every operation), but initialize `setupServer()` in `mocks/server.ts` with **zero** default handlers so every `*.integration-spec.ts(x)` must explicitly register expected calls via `server.use(...)`.
- **Pros:** Maximizes `onUnhandledRequest: "error"` strictness — any unexpected HTTP call in any test fails immediately, even to endpoints already present in `openapi.json`.
- **Cons:** High boilerplate in page and feature integration specs where child components trigger ambient reads (such as session hydration or category lists) alongside the primary interaction; diverges from `mocks/server.ts` (`setupServer(...handlers)`) in `.agents/rules/next-frontend-msw-mocks.md`.

### Option C: Ambient read-only (`GET`) global baseline + explicit per-test mutation (`POST`/`PUT`/`PATCH`/`DELETE`) registration

- Register only idempotent `GET` handlers (e.g., `GET /`, Bearer-guarded `GET /auth/me`) in global `setupServer(...handlers)`, while exporting typed `POST`/`PUT`/`PATCH`/`DELETE` handler builders for explicit `server.use(...)` registration in tests that exercise mutations.
- **Pros:** Catches accidental mutation requests via `onUnhandledRequest: "error"` while keeping ambient read queries automatic in UI integration tests.
- **Cons:** Creates an asymmetric rule ("`GET` works by default, `POST` throws unhandled request") that authors must remember across domains and requires changing existing documentation templates.

**Recommendation:** Option A (Global happy-path baseline covering all synced `openapi.json` & implemented `BffPaths` endpoints + Bearer-header guard on protected upstream routes) — Turns `mocks/` into a complete compile-time OpenAPI drift canary (`/` + all 9 `/auth/*` endpoints verified immediately by `tsc --noEmit`) and catches missing BFF Bearer-token forwarding automatically, trading strict unhandled-error traps on public baseline endpoints for ergonomic multi-component integration tests aligned with `testing-guide-next-frontend`.

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** openapi-msw, msw

---

## TD-04: Mock Data Architecture, Domain Organization & Error / Fault-Injection Strategy

**Scope:** Frontend

**Trigger:** Need to standardize how `next-frontend/mocks/` organizes domain handlers, fixture state, `ApiError` (`ErrorResponseDto`) builders, fault injection (`5xx` / network errors), and future non-OpenAPI external endpoints (S3/MinIO presigned URLs) across Phases 02–07.

**Context:** Depends on TD-03. Across Phases 02–07 (Auth, Videos, Channels, Comments, Likes, Search), integration suites need deterministic payloads typed from `lib/api/contracts.ts`, standardized `ApiError` responses (`{ statusCode, error, message: string | string[] }`, `auth-backend/TD-07`), deliberate contract-violating faults (`response.untyped(...)`, `nestHttp.untyped`, `HttpResponse.error()`), and MSW handlers for non-OpenAPI external URLs such as S3/MinIO presigned upload/stream URLs (`testing-guide-next-frontend/references/external-systems.md`).

**Options:**

### Option A: Stateless deterministic `Partial<T>` builders + domain-modular `mocks/{handlers,fixtures}/*` + shared `mocks/errors.ts`

- Split `mocks/` by domain (`mocks/fixtures/<domain>.ts` exporting pure `Partial<T>` override builders like `buildAuthUser(overrides = {})` composing frozen `baseX` literals typed via `@/lib/api/contracts`, with `@faker-js/faker` kept uninstalled at foundation and permitted later strictly as an opt-in local-seed escape hatch inside bulk-list builders `buildXList(n, seed)`; `mocks/handlers/<domain>.ts` exporting `nest<Domain>Handlers` / `bff<Domain>Handlers` plus a dedicated slot for non-OpenAPI external storage handlers, aggregated in `mocks/handlers.ts`), alongside `mocks/errors.ts` providing `buildApiError(statusCode, error, message)` and typed fault-injection helpers (`buildServerErrorResponse(response, body?)` wrapping `response.untyped(...)` and `buildNetworkErrorResponse()` wrapping `HttpResponse.error()`).
- **Pros:** Zero new dependencies; completely stateless across tests (impossible to leak mutated entities between specs); scales cleanly across Phases 02–07 without merge hotspots in a single file; enforces `@/lib/api/contracts` as single DTO source.
- **Cons:** Multi-step state transitions within a single integration test (e.g., `POST` followed by re-fetching updated `GET`) require a one-line `server.use(...)` override rather than mutating automatically in memory.

### Option B: Stateful in-memory entity store (`@msw/data` or custom resettable store) backing domain handlers

- Back domain handlers with an in-memory relational store (via `@msw/data` or a typed Map store reset in `afterEach`) so `POST`/`PATCH`/`DELETE` handlers mutate entities reflected automatically by subsequent `GET` calls within the same test.
- **Pros:** Multi-step CRUD interactions within a single component test reflect mutations automatically without manual `server.use(...)` sequencing.
- **Cons:** Re-implements backend persistence/filtering logic inside frontend mocks (drifting from real `nestjs-api` behavior covered by Playwright E2E), adds reset-lifecycle fragility if any store table is missed in `afterEach`, and introduces extra dependency/maintenance weight.

### Option C: Deterministic sequence factories (`fishery`) in a flat `mocks/{factories,handlers,errors}.ts` layout

- Add `fishery` (`devDependency`) to define sequence-backed typed factories (`authUserFactory.build(overrides)`) in `mocks/factories.ts` (resetting sequence counters in `afterEach`) while keeping all handlers in a single flat `mocks/handlers.ts`.
- **Pros:** Ergonomic `.build()` / `.buildList(n)` helpers for paginated video/comment grids in Phases 04–07 without non-deterministic `faker` randomness.
- **Cons:** Adds an external `devDependency` for simple object spreading (`{ ...DEFAULT, ...overrides }`), requires sequence-counter resets in `afterEach` for order-independent assertions, and turns flat `mocks/handlers.ts` into a merge hotspot across Phases 02–07.

**Recommendation:** Option A (Stateless deterministic `Partial<T>` builders in `mocks/fixtures/<domain>.ts` + domain-modular `mocks/handlers/<domain>.ts` + shared `mocks/errors.ts`) — Guarantees zero cross-test state leakage and zero extra dependencies while scaling cleanly across Phases 02–07 and S3/MinIO external mocks, trading automatic in-memory CRUD mutation (better verified end-to-end in Playwright against real PostgreSQL) for predictable, self-contained `server.use(...)` overrides.

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** openapi-msw, msw

---

## TD-05: Vitest + MSW Server Lifecycle Contract & Concurrency Isolation

**Scope:** Frontend

**Trigger:** Need to define the Vitest (`vitest.config.mts` + `vitest.setup.ts`) and `mocks/server.ts` lifecycle/concurrency contract on Node `25.6.0` (`vitest@4.1.12` + `jsdom@29.1.1` + `msw@2.15.0`) so `npm test` boots MSW cleanly with zero MSW v2/v3 API drift, DOM leaks, or `server-only` crashes.

**Context:** Depends on TD-01 and TD-03. Because `Dockerfile.dev` runs `node:25.6.0-slim` (excluded by `vitest@5` and `jsdom@31`'s `engines.node`), the Node-25-compatible `vitest@^4.1.12` + `jsdom@^29.1.1` + `@testing-library/jest-dom@^7.0.1` + `@vitejs/plugin-react@^5.2.0` + native Vite 8 `resolve.tsconfigPaths: true` + `@next/env@16.5.0` stack is installed now (leaving only Playwright E2E to a separate task). Four hazards must be handled in `mocks/server.ts`, `vitest.config.mts`, and `vitest.setup.ts`: (1) `msw@2.15.0` requires `onUnhandledRequest: "error"` and `import { http, HttpResponse } from "msw"` (not MSW v3's `onUnhandledFrame`); (2) with `globals: false` in `vitest.config.mts`, `@testing-library/react` does not auto-register `cleanup()` unless `afterEach` calls it explicitly; (3) `import "server-only"` in `lib/api/nest-client.ts` throws outside Next's `"react-server"` export condition unless resolved via a virtual Vite plugin (`serverOnlyDualEnvPlugin` in `vitest.config.mts`) that allows Node (`typeof window === "undefined"`) while still throwing in `jsdom`; and (4) Node 25 emits `--localstorage-file was provided without a valid path` in Vitest workers unless `execArgv: ["--no-experimental-webstorage"]` is set.

**Options:**

### Option A: Shared `server` + `mocks/server.ts` lifecycle helpers wired in `vitest.setup.ts` (`passWithNoTests: true`, `@next/env`, RTL `cleanup()`, `server-only` dual-env guard)

- Export `server = setupServer(...handlers)` alongside `MSW_LISTEN_OPTIONS = { onUnhandledRequest: "error" } as const` and lifecycle functions (`startMswServer()`, `resetMswServer()`, `stopMswServer()`) from `mocks/server.ts`, and wire `vitest.config.mts` (`serverOnlyDualEnvPlugin()`, `resolve.tsconfigPaths: true`, `environment: "jsdom"`, `execArgv: ["--no-experimental-webstorage"]`, `globals: false`, `passWithNoTests: true`, `setupFiles: ["./vitest.setup.ts"]`) + `vitest.setup.ts` (`loadEnvConfig(process.cwd())`, `beforeAll(startMswServer)`, `afterEach(() => { cleanup(); resetMswServer(); })`, `afterAll(stopMswServer)`). Standardize on sequential intra-file test execution, reserving `server.boundary(...)` only if a spec explicitly opts into `it.concurrent`.
- **Pros:** `npm test` runs and exits `0` immediately at foundation (`passWithNoTests: true`); encapsulates `msw@2.15.0`'s `onUnhandledRequest: "error"` contract; prevents RTL DOM leaks under `globals: false` and `import "server-only"` crashes in `@vitest-environment node` BFF tests while preserving client-import protection in `jsdom`.
- **Cons:** Authors cannot drop bare `server.use(...)` inside `it.concurrent(...)` tests within the same file without wrapping the callback in `server.boundary(...)`.

### Option B: Mandatory `server.boundary(...)` helper wrapper for all per-test overrides

- Export a `withMswBoundary(fn)` wrapper around `server.boundary(fn)` from `mocks/server.ts` alongside global `server.listen({ onUnhandledRequest: "error" })`, requiring every integration test that calls `server.use(...)` to wrap its test body in `withMswBoundary(async () => { ... })`.
- **Pros:** Isolates `server.use(...)` overrides per async execution context via Node `AsyncLocalStorage`, making `it.concurrent(...)` within a single spec file collision-free by construction.
- **Cons:** Adds mandatory wrapper boilerplate to every `*.integration-spec.ts(x)` test even though React Testing Library (`jsdom` DOM cleanup) already requires sequential intra-file execution for component tests.

### Option C: Per-suite factory (`createTestServer(...extraHandlers)`) without global `setupFiles` server

- Export a `createTestServer()` factory from `mocks/server.ts` instead of a shared singleton, requiring each `*.integration-spec.ts(x)` suite to instantiate and manage its own `listen`/`resetHandlers`/`close` lifecycle while unit (`*.spec.ts(x)`) files never load MSW.
- **Pros:** Avoids initializing MSW interceptors in pure unit test files (`*.spec.ts(x)`).
- **Cons:** Allows accidental network leaks in `*.spec.ts(x)` files (which `next-frontend/AGENTS.md` forbids from performing external I/O!), repeats lifecycle boilerplate across every integration suite, and contradicts `testing-guide-next-frontend/references/external-systems.md`.

**Recommendation:** Option A (Shared `server` + `mocks/server.ts` lifecycle helpers wired in `vitest.setup.ts` with `onUnhandledRequest: "error"`, `@next/env`, RTL `cleanup()`, and `server-only` dual-env guard) — Wires a working offline Vitest + MSW runner (`npm test` exit `0`) across both `jsdom` and `@vitest-environment node`, blocking unintended network I/O across unit and integration suites without per-test wrapper ceremony.

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** msw, vitest, @testing-library/react, @testing-library/jest-dom, @vitejs/plugin-react, @next/env

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|----|-------|----------|----------------|--------|
| TD-01 | Frontend | MSW Runtime Targets & Local Dev / Browser Mocking Scope | Option A (`msw/node` only for offline automated tests) | Option A |
| TD-02 | Frontend | Dual-Environment (`node` vs `jsdom`) URL, Env Proxy & `fetch` Binding Contract | Option A (Unified dual-env `mocks/http.ts` + late-bound `globalThis.fetch` & DOM-origin resolution in `lib/api/*-client.ts`) | Option A |
| TD-03 | Frontend | Baseline Default Handlers Policy, Initial OpenAPI Coverage & Protected-Endpoint Auth Guard | Option A (Global happy-path baseline for all synced `openapi.json` & `BffPaths` endpoints + Bearer-header guard on protected routes) | Option A |
| TD-04 | Frontend | Mock Data Architecture, Domain Organization & Error / Fault-Injection Strategy | Option A (Stateless deterministic `Partial<T>` builders in `mocks/fixtures/*` + domain `mocks/handlers/*` + `mocks/errors.ts`) | Option A |
| TD-05 | Frontend | Server Lifecycle Contract, Concurrency Isolation & Runner-Bootstrap Handoff | Option A (Shared `server` + exported `msw@2.15.0` lifecycle helpers with `onUnhandledRequest: "error"` and `resetHandlers()`) | Option A |
