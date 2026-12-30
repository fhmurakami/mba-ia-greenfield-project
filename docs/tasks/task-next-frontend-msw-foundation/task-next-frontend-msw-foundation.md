---
kind: task
name: task-next-frontend-msw-foundation
test_specs_aware: true
sources_mtime:
  docs/tasks/task-next-frontend-msw-foundation/context.md: "2026-12-29 20:25:22.489131749 -0300"
  docs/tasks/task-next-frontend-msw-foundation/library-refs.md: "2026-12-29 20:25:22.463136150 -0300"
  docs/decisions/technical-decisions-next-frontend-msw-foundation.md: "2026-12-29 20:23:09.372648008 -0300"
  docs/decisions/technical-decisions-next-frontend-config-base.md: "2026-12-29 13:22:26.034449126 -0300"
  docs/decisions/technical-decisions-next-frontend-openapi-typing.md: "2026-12-29 13:22:26.034449126 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 10:06:41.364928161 -0300"
  .agents/skills/testing-guide-next-frontend/SKILL.md: "2026-12-24 15:59:11.310466798 -0300"
---

# Next Frontend MSW Foundation

## Objective

Vitest + MSW foundation architecture for next-frontend (vitest@4.1.12 + msw@2.15.0 + openapi-msw@2.1.1): runtime targets, dual-environment (node vs jsdom) env/URL/fetch binding contract, baseline OpenAPI handler & auth-guard policy, domain fixture/error/fault organization, and Vitest + MSW server lifecycle & documentation alignment.

---

## Step Implementations

### SI-1 — Dual-env `mocks/http.ts`, late-bound `fetch` & MSW rule alignment

**Description:** Remove `@/lib/env` from `mocks/http.ts`, make `bffClient`/`nestClient` late-bind `globalThis.fetch`, resolve relative `/api` URLs in `http(s)` DOM environments, and align `.agents/rules/next-frontend-msw-mocks.md`.

**Technical actions:**

1. Update `next-frontend/mocks/http.ts` — remove `@/lib/env` import; export `TEST_API_URL = process.env.API_URL || "http://nestjs-api:3000"`, `nestHttp = createOpenApiHttp<paths>({ baseUrl: TEST_API_URL })`, and `bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" })` (per `next-frontend-msw-foundation/TD-02`).
2. Update `next-frontend/lib/api/bff-client.ts` — pass late-bound `fetch: (input) => globalThis.fetch(input)` and resolve relative `/api` against `window.location.origin` when `typeof window !== "undefined"` and `window.location?.origin` starts with `http://` or `https://` (per `next-frontend-msw-foundation/TD-02`).
3. Update `next-frontend/lib/api/nest-client.ts` — pass late-bound `fetch: (input) => globalThis.fetch(input)` (per `next-frontend-msw-foundation/TD-02`).
4. Update `.agents/rules/next-frontend-msw-mocks.md` — align `mocks/http.ts` contract with `TEST_API_URL` (no `@/lib/env` import) and `msw/node` only (per `next-frontend-msw-foundation/TD-01`, `next-frontend-msw-foundation/TD-02`).

**Tests:** _(empty — test runner not bootstrapped yet; verified by `typecheck`, `lint`, and `build`)_

**Dependencies:** none

**Acceptance criteria:**

- `next-frontend/mocks/http.ts` does not import `@/lib/env` and exports `TEST_API_URL`, `nestHttp`, and `bffHttp`.
- `next-frontend/lib/api/bff-client.ts` and `next-frontend/lib/api/nest-client.ts` both pass `fetch: (input) => globalThis.fetch(input)`.
- `bff-client.ts` resolves relative `/api` URLs against `window.location.origin` in `http://`/`https://` DOM environments without breaking server-side imports.
- `.agents/rules/next-frontend-msw-mocks.md` matches the `TEST_API_URL` dual-env contract.

---

### SI-2 — Error helpers, deterministic fixtures & modular OpenAPI handlers

**Description:** Create `mocks/errors.ts`, stateless deterministic `Partial<T>` domain fixtures, and modular `mocks/handlers/*` covering `GET /` and all 9 `/auth/*` synced OpenAPI routes with Bearer auth guards.

**Technical actions:**

1. Create `next-frontend/mocks/errors.ts` — export `buildApiError(statusCode, error, message)` matching `ErrorResponseDto`, plus fault-injection helpers wrapping `response.untyped(HttpResponse.json(body, { status: 500 }))` and `HttpResponse.error()` (per `next-frontend-msw-foundation/TD-04`, `auth-backend/TD-07`).
2. Create `next-frontend/mocks/fixtures/auth.ts` — stateless deterministic `Partial<T>` fixture builders typed against `lib/api/contracts.ts` / `lib/api/schema.d.ts` with zero mutable shared state (per `next-frontend-msw-foundation/TD-04`).
3. Create `next-frontend/mocks/handlers/auth.ts` — baseline happy-path handlers for all 9 `/auth/*` synced `openapi.json` operations using `nestHttp`, plus a shared `Authorization: Bearer <token>` guard returning `401 ErrorResponseDto` on `GET /auth/me` and `POST /auth/logout` (per `next-frontend-msw-foundation/TD-03`).
4. Create `next-frontend/mocks/handlers/health.ts` — baseline `GET /` handler via `nestHttp` and document external non-OpenAPI storage handler slot via `nestHttp.untyped` / `http` (per `next-frontend-msw-foundation/TD-03`, `next-frontend-msw-foundation/TD-04`).

**Tests:** _(empty — test runner not bootstrapped yet; compile-time verified against `lib/api/schema.d.ts` via `npm run typecheck`)_

**Dependencies:** SI-1

**Acceptance criteria:**

- `mocks/errors.ts` exports `buildApiError` returning `{ statusCode, error, message }` and network/5xx fault helpers.
- `mocks/fixtures/auth.ts` exports pure deterministic `Partial<T>` builders with no module-level mutable state.
- `mocks/handlers/auth.ts` covers all 9 `/auth/*` operations declared in `lib/api/schema.d.ts` and returns `401 ErrorResponseDto` on `GET /auth/me` and `POST /auth/logout` when `Authorization: Bearer <token>` is absent.
- `mocks/handlers/health.ts` covers `GET /` using `nestHttp`.

---

### SI-3 — Handler composition, `msw@2.15.0` server lifecycle, Vitest bootstrap & documentation alignment

**Description:** Compose domain handlers in `mocks/handlers.ts`, export `msw@2.15.0` lifecycle helpers in `mocks/server.ts`, install and wire Vitest (`vitest.config.mts` + `vitest.setup.ts` + `package.json` `test*` scripts), update `next-frontend/AGENTS.md` and `testing-guide-next-frontend` status from pending to Vitest+MSW wired, and verify container quality gates including `npm test`.

**Technical actions:**

1. Update `next-frontend/mocks/handlers.ts` — compose the exported `handlers` array from `mocks/handlers/auth.ts`, `mocks/handlers/health.ts`, and any implemented `BffPaths` handlers (per `next-frontend-msw-foundation/TD-03`).
2. Update `next-frontend/mocks/server.ts` — export `server = setupServer(...handlers)`, `MSW_LISTEN_OPTIONS = { onUnhandledRequest: "error" } as const`, `startMswServer = () => server.listen(MSW_LISTEN_OPTIONS)`, `resetMswServer = () => server.resetHandlers()`, and `stopMswServer = () => server.close()` using `msw/node` only (per `next-frontend-msw-foundation/TD-01`, `next-frontend-msw-foundation/TD-05`).
3. Install Node-25-compatible Vitest + Testing Library + `jsdom` + `@next/env` devDependencies, add `test` (`vitest run`), `test:watch` (`vitest`), and `test:cov` (`vitest run --coverage`) to `next-frontend/package.json`, and create `next-frontend/vitest.config.mts` (`passWithNoTests: true`) + `next-frontend/vitest.setup.ts` (`@next/env` `loadEnvConfig`, `server-only` dual-env guard, RTL `cleanup()`, and `startMswServer`/`resetMswServer`/`stopMswServer`) (per `next-frontend-msw-foundation/TD-05`).
4. Update `next-frontend/AGENTS.md` and `.agents/skills/testing-guide-next-frontend/` to mark Vitest + MSW as wired (leaving Playwright `test:e2e` pending its dedicated task) and point to `.agents/rules/next-frontend-msw-mocks.md` as single source of truth.
5. Run sequential verification inside `next-frontend` container: `npx --no-install next typegen`, `npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` (per `next-frontend/AGENTS.md`).

**Tests:** _(smoke-gated by `npm test` exiting `0` with `passWithNoTests: true`, plus `typecheck`, `lint`, and `build`)_

**Dependencies:** SI-2

**Acceptance criteria:**

- `next-frontend/mocks/handlers.ts` aggregates all modular domain handlers with no inline duplicate endpoint definitions.
- `next-frontend/mocks/server.ts` exports `server`, `MSW_LISTEN_OPTIONS`, `startMswServer`, `resetMswServer`, and `stopMswServer`, using `onUnhandledRequest: "error"`.
- `next-frontend/vitest.config.mts`, `next-frontend/vitest.setup.ts`, and `package.json` scripts (`test`, `test:watch`, `test:cov`) exist and `npm test` exits `0` cleanly inside the container.
- `next-frontend/AGENTS.md` and `.agents/skills/testing-guide-next-frontend/SKILL.md` reflect Vitest + MSW wired status (Playwright E2E still separate).
- No `msw/browser` import, `public/mockServiceWorker.js`, or `instrumentation.ts` dev hook exists in `next-frontend/`.
- `npx --no-install next typegen`, `npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` exit with code `0` inside the `next-frontend` container.

---

## Technical Specifications

### Frontend Runtime

#### next-frontend-msw-foundation/TD-01 — MSW Runtime Targets & Local Dev / Browser Mocking Scope

**Pattern:** Preserves the minimal `lib/env.ts` contract (`next-frontend-config-base/TD-05`) and zero-bundle-leak production/dev surface without maintaining `public/mockServiceWorker.js` or a fragile `instrumentation.ts` dev hook, trading browser-only `next dev` offline prototyping for clean separation between Vitest+MSW offline tests and Playwright full-stack E2E.

**Setup:**

```ts
// next-frontend/mocks/server.ts
import { setupServer } from "msw/node";
export const server = setupServer(...handlers);
```

**Aplicação:** Applies to offline automated tests under `next-frontend/**/__tests__/**/*.integration-spec.{ts,tsx}` using `msw/node` only.
- **Excludes / boundaries:** No `public/mockServiceWorker.js` worker script, no `msw/browser` setup, and no `instrumentation.ts` dev hook; Playwright E2E (`next-frontend/tests/*.e2e-spec.ts`) runs against the real stack.

**Migração:** _No existing files require refactor — Setup SI is the only application of this pattern in the current phase._

**Verificação:**
- **Unit:** Verify no `msw/browser` imports or `public/mockServiceWorker.js` exist in `next-frontend/`.
- **Integration:** All HTTP interception runs in Node via `setupServer` from `msw/node`.

#### next-frontend-msw-foundation/TD-02 — Dual-Env (`node` vs `jsdom`) URL, Env & `fetch` Binding

**Pattern:** Eliminates all three `jsdom`/`node` crashes while keeping `lib/env.ts`'s client-access protection intact, preserving the `mocks/http.ts` barrel from `next-frontend-openapi-typing/TD-05`, and guaranteeing `bffClient` singletons never bypass `server.listen()`.

**Setup:**

```ts
// next-frontend/mocks/http.ts
export const TEST_API_URL = process.env.API_URL || "http://nestjs-api:3000";
export const nestHttp = createOpenApiHttp<paths>({ baseUrl: TEST_API_URL });
export const bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" });

// next-frontend/lib/api/bff-client.ts & next-frontend/lib/api/nest-client.ts
fetch: (input) => globalThis.fetch(input)
```

**Aplicação:** Applies to `next-frontend/mocks/http.ts`, `next-frontend/lib/api/bff-client.ts`, `next-frontend/lib/api/nest-client.ts`, and `.agents/rules/next-frontend-msw-mocks.md`.
- **Excludes / boundaries:** `mocks/http.ts` must never import `@/lib/env` (preserves `server-only` / client-access protection in `jsdom`).

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/mocks/http.ts` | Uses `@/lib/env` for `baseUrl` | Replace with `TEST_API_URL = process.env.API_URL \|\| "http://nestjs-api:3000"` | SI-01.1 |
| `next-frontend/lib/api/bff-client.ts` | Uses eager default `globalThis.fetch` and raw `baseUrl: "/api"` | Pass late-bound `fetch: (input) => globalThis.fetch(input)` and resolve `/api` against `window.location.origin` when in `http(s)` DOM | SI-01.1 |
| `next-frontend/lib/api/nest-client.ts` | Uses eager default `globalThis.fetch` | Pass late-bound `fetch: (input) => globalThis.fetch(input)` | SI-01.1 |
| `.agents/rules/next-frontend-msw-mocks.md` | References `@/lib/env` in `mocks/http.ts` | Align rule text with `TEST_API_URL` dual-env contract | SI-01.1 |

**Verificação:**
- **Unit:** `npx --no-install next typegen && npm run typecheck` inside `next-frontend` container exits `0`.
- **Integration:** Importing `bffClient` / `nestClient` before `server.listen()` still routes requests through MSW in both `node` and `jsdom`.

#### next-frontend-msw-foundation/TD-03 — Baseline Handlers Policy, OpenAPI Coverage & Auth Guard

**Pattern:** Turns `mocks/` into a complete compile-time OpenAPI drift canary (`/` + all 9 `/auth/*` endpoints verified immediately by `tsc --noEmit`) and catches missing BFF Bearer-token forwarding automatically, trading strict unhandled-error traps on public baseline endpoints for ergonomic multi-component integration tests aligned with `testing-guide-next-frontend`.

**Setup:**

```ts
// next-frontend/mocks/handlers/auth.ts (protected upstream route guard)
if (!request.headers.get("authorization")?.startsWith("Bearer ")) {
  return response(401).json(buildApiError(401, "UNAUTHORIZED", "Missing Bearer token"));
}
```

**Aplicação:** Applies to `next-frontend/mocks/handlers/` and `next-frontend/mocks/handlers.ts`, covering `GET /` + all 9 `/auth/*` synced `openapi.json` operations and implemented `BffPaths` endpoints. Protected upstream routes (`GET /auth/me`, `POST /auth/logout`) enforce the shared `Authorization: Bearer <token>` guard.

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/mocks/handlers.ts` | Single flat handler file | Compose domain-modular `handlers` array from `mocks/handlers/*` | SI-01.3 |

**Verificação:**
- **Unit:** `npm run typecheck` validates every handler status code and body against `lib/api/schema.d.ts`.
- **Integration:** Requests to `GET /auth/me` or `POST /auth/logout` without `Authorization: Bearer <token>` return `401 ErrorResponseDto`.

#### next-frontend-msw-foundation/TD-04 — Mock Data Architecture, Domain Org & Error/Fault Strategy

**Pattern:** Guarantees zero cross-test state leakage and zero extra dependencies while scaling cleanly across Phases 02–07 and S3/MinIO external mocks, trading automatic in-memory CRUD mutation (better verified end-to-end in Playwright against real PostgreSQL) for predictable, self-contained `server.use(...)` overrides.

**Setup:**

```ts
// next-frontend/mocks/errors.ts
buildApiError(statusCode, error, message)
response.untyped(HttpResponse.json(body, { status: 500 }))
HttpResponse.error()
```

**Aplicação:** Applies to `next-frontend/mocks/errors.ts`, `next-frontend/mocks/fixtures/<domain>.ts`, and `next-frontend/mocks/handlers/<domain>.ts` (plus external non-OpenAPI storage handler slot via `nestHttp.untyped` / `http`). Fixtures are stateless deterministic `Partial<T>` builders.

**Migração:** _No existing files require refactor — Setup SI is the only application of this pattern in the current phase._

**Verificação:**
- **Unit:** `npm run typecheck` confirms fixture builders match `lib/api/contracts.ts` / `lib/api/schema.d.ts` types with zero mutable shared state.

#### next-frontend-msw-foundation/TD-05 — Server Lifecycle, Concurrency Isolation & Runner Handoff

**Pattern:** Pins the verified `msw@2.15.0` option contract inside `mocks/server.ts` for a 3-line `vitest.setup.ts` handoff and blocks unintended network I/O across both unit and integration suites, trading `it.concurrent` intra-file `server.use()` support (already incompatible with shared `jsdom` DOM trees) for zero per-test wrapper ceremony.

**Setup:**

```ts
// next-frontend/mocks/server.ts
export const MSW_LISTEN_OPTIONS = { onUnhandledRequest: "error" } as const;
export const startMswServer = () => server.listen(MSW_LISTEN_OPTIONS);
export const resetMswServer = () => server.resetHandlers();
export const stopMswServer = () => server.close();
```

**Aplicação:** Applies to `next-frontend/mocks/server.ts` as the handoff contract for the future `vitest.setup.ts` bootstrap (`beforeAll(startMswServer)`, `afterEach(resetMswServer)`, `afterAll(stopMswServer)`). Uses `msw@2.15.0`'s `onUnhandledRequest: "error"` (not MSW v3's `onUnhandledFrame`).

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/mocks/server.ts` | Bare `setupServer(...handlers)` export | Export `MSW_LISTEN_OPTIONS`, `startMswServer`, `resetMswServer`, `stopMswServer` alongside `server` | SI-01.3 |

**Verificação:**
- **Unit:** `npm run typecheck` and `npm run lint` pass with `msw@2.15.0` option types.
- **Integration:** Future Vitest suites fail fast on any unhandled HTTP request and reset overrides sequentially between tests.

---

<!-- phase-a-complete -->

## Dependency Map

```text
SI-1 (Dual-env mocks/http.ts, late-bound fetch & MSW rule alignment)
└── SI-2 (Error helpers, deterministic fixtures & modular OpenAPI handlers)
    └── SI-3 (Handler composition, msw@2.15.0 server lifecycle & container verification)
```

---

## Deliverables

- [x] `SI-1` — Dual-env `mocks/http.ts`, late-bound `fetch` in `lib/api/bff-client.ts` & `lib/api/nest-client.ts`, and `.agents/rules/next-frontend-msw-mocks.md` aligned
- [x] `SI-2` — `mocks/errors.ts`, `mocks/fixtures/auth.ts`, `mocks/handlers/auth.ts`, and `mocks/handlers/health.ts` created
- [x] `SI-3` — `mocks/handlers.ts` composed, `mocks/server.ts` lifecycle helpers wired into `vitest.config.mts` + `vitest.setup.ts` + `package.json` `test*` scripts, and `next-frontend/AGENTS.md` + `testing-guide-next-frontend` updated
- [x] Container verification (`next-frontend`): `docker compose -f next-frontend/compose.yaml exec -T next-frontend npx --no-install next typegen`
- [x] Container verification (`next-frontend`): `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck`
- [x] Container verification (`next-frontend`): `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run lint`
- [x] Container verification (`next-frontend`): `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run build`
- [x] Container verification (`next-frontend`): `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm test`
