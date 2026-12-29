---
scope_type: ad-hoc
related_phases: []
status: decided
date: 2026-12-27
scope_description: "OpenAPI contract consumption architecture for next-frontend (Next.js 16.5): local openapi.json copy for Docker isolation, codegen and typed HTTP client tooling, build-time vs committed artifact lifecycle, BFF Route Handler to component (RSC & Client) type propagation, server/client transport split, and schema-driven MSW mocking."
---

# Technical Decisions — Frontend OpenAPI Consumption, BFF Typing & MSW Contract Integration (Next.js)

_Subprojects in scope:_

- `next-frontend/` — Next.js `16.5.0` (`react@19.3.1`, TypeScript `5.9.3`, `cacheComponents: true`, `openapi-typescript@7.13.0`, `@t3-oss/env-nextjs@0.13.11`) frontend consuming a **local copy of `openapi.json` inside `next-frontend/`** (copied from `nestjs-project/openapi.json` so codegen, builds, typechecks, and Vitest/MSW tests execute strictly inside the `next-frontend` Docker container without crossing the `.:/home/node/app` bind mount); owns `TD-01` through `TD-05`.
- `nestjs-project/` — NestJS `11.2.10` (`@nestjs/swagger@11.4.8`) backend referenced as the canonical upstream OpenAPI 3.0 producer (`nestjs-project/openapi.json` per `openapi-docs-nestjs/TD-01..05` and `ErrorResponseDto` per `auth-backend/TD-07`), from which `next-frontend/`'s local `openapi.json` copy is synchronized (`TD-02`; no open backend runtime decision in this document).

---

## TD-01: OpenAPI Codegen & Typed HTTP Client Tooling

**Scope:** Frontend

**Trigger:** Need to choose the codegen and typed HTTP client stack for consuming the local `openapi.json` copy (synced from `nestjs-project/openapi.json`) inside the `next-frontend/` Docker container without duplicating DTO interfaces or breaking Next.js 16.5 `fetch` semantics.

**Context:** `openapi-docs-nestjs/TD-05` established `nestjs-project/openapi.json` as the upstream OpenAPI 3.0 artifact and installed `openapi-typescript@7.13.0` (`lib/api/schema.d.ts`), but initially pointed `api:types` at `../nestjs-project/openapi.json` on the host and left the runtime HTTP client layer undecided. Because `next-frontend/` runs inside Docker (`volumes: - .:/home/node/app`), `next-frontend/` will consume a **local `openapi.json` copy** inside its own directory so codegen runs inside the container. Among the six requested candidates (`openapi-typescript`, `openapi-fetch`, `orval`, `openapi-typescript-codegen`, `Kubb`, `hey-api`), `openapi-typescript-codegen` is officially deprecated and unmaintained on npm and is evaluated via its active fork `@hey-api/openapi-ts`. Choosing Option C or D revises the frontend codegen half of `openapi-docs-nestjs/TD-05`, whereas Options A and B retain `lib/api/schema.d.ts`.

**Options:**

### Option A: `openapi-typescript` (`.d.ts` only) + `openapi-fetch` (generic `fetch` client)

- Retains `openapi-typescript@7.13.0` to emit zero-runtime `paths`, `operations`, and `components` types in `lib/api/schema.d.ts`, and adds `openapi-fetch` (`^0.17.0`, from the same `@openapi-ts` monorepo) via `createClient<paths>()`. Calls return a discriminated `{ data, error, response }` tuple over native `globalThis.fetch` with request/response middleware and full `RequestInit` passthrough.
- **Pros:** Zero generated runtime JS files; ~2–3 KB gzip footprint; automatic narrowing of `200`/`201` payloads, `204` empty bodies, and `4xx`/`5xx` `ErrorResponseDto` without throwing exceptions; preserves existing `openapi-docs-nestjs/TD-05` setup and native Next.js 16 / `msw/node` `fetch` compatibility.
- **Cons:** Method calls remain path-keyed (`client.POST("/auth/login", { body })`) rather than named SDK functions (`login(body)`), and non-OpenAPI endpoints require a TypeScript `paths`-shaped interface to use the same client.

### Option B: `openapi-typescript` (types only) + custom project `fetch` wrapper

- Uses `openapi-typescript@7.13.0` alone with zero third-party client runtime, authoring an internal generic wrapper in `lib/api/` over `paths` / `operations` to interpolate URL parameters, serialize query strings, and parse JSON vs `204` and `ErrorResponseDto` responses.
- **Pros:** Zero additional npm dependencies (`0 KB` third-party client code) and complete local control over signature ergonomics, headers, and error normalization.
- **Cons:** Re-implements and must unit-test ~150 lines of complex TypeScript path-template, query-serializer, empty-body (`204`), and status-code discriminated union generics that `openapi-fetch` already maintains against `openapi-typescript@7.13.0`.

### Option C: `@hey-api/openapi-ts` (`@hey-api/client-fetch` / `@hey-api/client-next`)

- Replaces `openapi-typescript` with `@hey-api/openapi-ts` (`^0.99.0`, the maintained successor to deprecated `openapi-typescript-codegen`) to generate runtime SDK functions (`sdk.gen.ts`), standalone DTO types (`types.gen.ts`), and a Next.js/Fetch client (`client.gen.ts`), optionally adding its `'msw'` plugin.
- **Pros:** Generates ergonomic per-operation functions (`authControllerLogin(...)`) alongside flat TypeScript types, supports Next.js `RequestInit` extensions natively, and eliminates path-string call sites.
- **Cons:** Replaces `openapi-docs-nestjs/TD-05` (`openapi-typescript` + `lib/api/schema.d.ts` already referenced in `next-frontend/AGENTS.md`); commits or builds multi-file `.gen.ts` runtime JS that requires ESLint/formatter exclusions; couples function names to NestJS `Controller_method` `operationId`s.

### Option D: Multi-plugin runtime & mock codegen (`Orval` v8 or `Kubb` v5)

- Replaces `openapi-typescript` with a full codegen pipeline (`orval@^8.54.0` with `client: 'fetch'` and `mocks`, or `kubb@^5.43.0` with `@kubb/plugin-ts`, `@kubb/plugin-fetch`, and `@kubb/plugin-msw`) generating typed `fetch` functions, model files, and MSW handlers in one config (`orval.config.ts` / `kubb.config.ts`).
- **Pros:** Unified generator capable of emitting `fetch` clients, MSW handlers, Faker fixtures, and future TanStack Query/SWR hooks or Zod schemas from `openapi.json`.
- **Cons:** Heavy dependency/config surface for an App Router project with no client query cache or generated Zod need; replaces `openapi-docs-nestjs/TD-05`; `@kubb/plugin-msw` v5 strictly requires MSW v3 (`msw/http`), and generated Faker mocks introduce non-deterministic test data.

**Recommendation:** Option A (`openapi-typescript` + `openapi-fetch`) — Builds directly on the already-installed `openapi-typescript@7.13.0` (`openapi-docs-nestjs/TD-05`) with zero generated runtime JS churn while gaining compile-time path/query/body checking and `{ data, error, response }` `ErrorResponseDto` narrowing over native `fetch`, avoiding custom generic plumbing (Option B) and multi-file runtime SDK generators (Options C and D).

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** openapi-typescript, openapi-fetch

---

## TD-02: Local OpenAPI Spec Copy & Codegen Execution Lifecycle

**Scope:** Repo-wide

**Trigger:** Need to define how `next-frontend/` consumes its local copy of `nestjs-project/openapi.json` inside Docker and whether generated TypeScript artifacts (`lib/api/schema.d.ts`) are committed to Git or generated at build/install time.

**Context:** Depends on TD-01. Because `next-frontend` runs inside Docker (`next-frontend/compose.yaml` sets `context: .` and mounts only `.:/home/node/app`), `../nestjs-project/openapi.json` is unreachable inside the container and previously forced `npm run api:types` to be a host-only exception. To keep every `npm`/`npx` command inside Docker without cross-subproject volume mounts, `next-frontend/` stores a **local copy of `openapi.json`** (copied from `nestjs-project/openapi.json` whenever backend endpoints/DTOs change) and runs `api:types` against that local file inside the `next-frontend` container. Given this local `openapi.json` copy, the remaining choice is when codegen runs and whether generated TypeScript output is tracked in Git.

**Options:**

### Option A: Committed local `openapi.json` copy + committed generated `lib/api/schema.d.ts` + CI sync/drift check

- Commits both the synced local `openapi.json` copy inside `next-frontend/` and the generated `lib/api/schema.d.ts` to Git. Whenever backend contracts change, `nestjs-project/openapi.json` is copied into `next-frontend/` and `npm run api:types` executes **inside the `next-frontend` container**; CI verifies spec parity (`cmp`/`diff` between `nestjs-project/openapi.json` and `next-frontend`'s local copy) plus `git diff --exit-code`.
- **Pros:** 100% container-native workflow (`compose.yaml` stays isolated with zero host Node/npm usage and standalone `context: next-frontend` Docker builds); zero `predev`/`prebuild`/`pretest` codegen latency; clean clones immediately typecheck and power IDE IntelliSense; PRs display exact TypeScript contract diffs.
- **Cons:** Commits two synchronized contract files in `next-frontend/` (the local `openapi.json` copy and `lib/api/schema.d.ts`), requiring an explicit copy + container `npm run api:types` regeneration step on backend DTO changes.

### Option B: Committed local `openapi.json` copy + build-time codegen (`lib/api/schema.d.ts` gitignored + `pre*` hooks)

- Commits only the local `openapi.json` copy inside `next-frontend/`, adds generated TypeScript output (`lib/api/schema.d.ts`) to `next-frontend/.gitignore`, and runs `api:types` automatically inside the `next-frontend` container via `predev`, `prebuild`, `pretypecheck`, and `pretest` hooks (with CI verifying only that the local `openapi.json` copy matches `nestjs-project/openapi.json`).
- **Pros:** Keeps `next-frontend` Docker builds and `compose.yaml` completely self-contained (reading the local `openapi.json` copy) while eliminating generated `.d.ts` files and `.d.ts` merge conflicts from Git, and guarantees `schema.d.ts` never drifts from `next-frontend`'s local `openapi.json`.
- **Cons:** Fresh checkouts lack `lib/api/schema.d.ts` for editor/IDE IntelliSense until a container script runs; adds repeated codegen overhead to every `build`, `test`, and `typecheck` command; requires untrack-migrating the already-committed `lib/api/schema.d.ts`.

### Option C: Committed local `openapi.json` copy + install-time codegen (`postinstall` inside container, gitignored output)

- Commits the local `openapi.json` copy inside `next-frontend/`, gitignores `lib/api/schema.d.ts`, and runs `api:types` inside the `next-frontend` container during `npm install` (`postinstall`), supplemented by manual container `npm run api:types` whenever the local `openapi.json` copy is updated.
- **Pros:** Avoids committing generated TypeScript files to Git and avoids per-command `prebuild`/`pretest` startup latency while running natively inside the `next-frontend` container.
- **Cons:** Multi-stage production Dockerfiles (`COPY package*.json` + `RUN npm ci` before `COPY . .`) must explicitly copy the local `openapi.json` alongside `package*.json` so `postinstall` succeeds, and pulling updates to the local `openapi.json` via `git pull` leaves stale local types when `package.json` is unchanged.

**Recommendation:** Option A (Committed local `openapi.json` copy in `next-frontend/` + committed `lib/api/schema.d.ts` regenerated inside the `next-frontend` container + CI parity/drift check) — Eliminates the host-only `api:types` exception so all commands run inside Docker against the local `openapi.json` copy, while preserving instant container `typecheck`/`build`/`test` runs, immediate IDE readiness on clean checkouts, and auditable TypeScript contract diffs in PRs.

**Decision:** Option A

---

## TD-03: BFF Route Handler ↔ Component Contract Sharing & Re-Export Strategy

**Scope:** Frontend

**Trigger:** Need a single type-sharing architecture so BFF Route Handlers (`app/api/**/route.ts`) and frontend consumers share `openapi.json` contracts without duplicating DTOs or mis-typing BFF-adapted endpoints.

**Context:** Depends on TD-01. While many BFF routes proxy NestJS 1:1 (e.g., `POST /api/auth/register`, `POST /api/auth/forgot-password`), session-mediating BFF routes transform the wire contract — e.g., `POST /api/auth/login` consumes `LoginDto` but moves NestJS's `AuthTokensResponseDto` (`access_token`, `refresh_token`) into `httpOnly` cookies rather than returning raw tokens to browser JS, and `POST /api/auth/refresh` reads the refresh cookie instead of expecting `RefreshTokenDto` from the client. All BFF errors must also preserve `ErrorResponseDto` (`{ statusCode, error, message }`, `auth-backend/TD-07`).

**Options:**

### Option A: Domain contract type aliases (`lib/api/contracts/*.ts`) + derived `BffPaths` schema map

- Re-exports named domain types (`LoginDto`, `AuthUserResponseDto`, `ApiError = components["schemas"]["ErrorResponseDto"]`) in `lib/api/contracts/*.ts` (compile-time `export type` only, zero runtime barrel cost) and defines a `BffPaths` interface (`lib/api/bff-schema.ts`) that references NestJS `paths["/..."]` directly for 1:1 passthrough routes while overriding request/response types only on BFF-transformed endpoints. Route Handlers type `NextResponse.json<...>()` from `BffPaths`, and Layer (b) consumes `createClient<BffPaths>({ baseUrl: "/api" })`.
- **Pros:** True single source of truth derived from `lib/api/schema.d.ts` with zero duplicated DTO fields; compile-time errors if a client calls an unimplemented `/api/*` route; honestly models `httpOnly` cookie stripping/aggregation on BFF routes while reusing the exact same `{ data, error, response }` client API and `ErrorResponseDto` shape in both layers.
- **Cons:** Requires adding a 1-line `BffPaths` entry per exposed `app/api/**/route.ts` endpoint (or explicit type override when the BFF transforms the NestJS payload).

### Option B: Direct 1:1 reuse of raw NestJS `paths` (`createClient<paths>({ baseUrl: "/api" })`)

- Re-exports `components["schemas"]` aliases from `lib/api/types.ts` and instantiates the Layer (b) client directly with unaltered `createClient<paths>({ baseUrl: "/api" })`, requiring every BFF Route Handler to mirror NestJS's path, request body, and response body 1:1.
- **Pros:** Zero `BffPaths` mapping boilerplate — every endpoint in `nestjs-project/openapi.json` is typed on `/api/*` automatically.
- **Cons:** Mis-types BFF-adapted routes (e.g., claims `POST /api/auth/login` returns `refresh_token` in JSON to the browser and `POST /api/auth/refresh` requires `{ refresh_token }` in the browser request body) and allows components to call NestJS paths that have no `app/api/**/route.ts` handler, failing with `404` only at runtime.

### Option C: Re-exported schema DTO aliases + handwritten per-endpoint BFF fetcher functions

- Re-exports DTO aliases from `lib/api/schema.d.ts` and writes one manual typed function per BFF Route Handler (`lib/api/bff/auth.ts`: `login(dto: LoginDto)`, `register(dto: RegisterDto)`) paired with exported route response types, without a `paths`-driven client on Layer (b).
- **Pros:** Idiomatic named functions (`login(...)`) tailored to each BFF route's exact browser contract, exposing only implemented BFF endpoints to callers.
- **Cons:** Repetitive `fetch("/api/...")`, URL/query construction, and `ErrorResponseDto` parsing boilerplate for every BFF route across Phases 02–07, creating two divergent HTTP client patterns between Layer (a) and Layer (b).

**Recommendation:** Option A (Domain `export type` aliases in `lib/api/contracts/*.ts` + derived `BffPaths` map powering `createClient<BffPaths>({ baseUrl: "/api" })`) — Keeps `lib/api/schema.d.ts` as the single DTO and `ErrorResponseDto` source across both layers while accurately typing `httpOnly` cookie transformations and restricting Layer (b) calls to actually implemented `/api/**` Route Handlers.

**Decision:** Option A (adapted: single `lib/api/contracts.ts` barrel with explicit `export type` aliases from `paths[...]` / `components["schemas"]` + derived `BffPaths` map in `lib/api/bff-schema.ts`)

**Renders in:** frontend-runtime

---

## TD-04: RSC vs Client Component Transport Boundary & Client Isolation

**Scope:** Frontend

**Trigger:** Need to define how React Server Components (RSCs) versus Client Components (`"use client"`) execute typed requests under Next.js 16.5 (`cacheComponents: true`) and Docker port mapping (`3001:3000`).

**Context:** Depends on TD-01 and TD-03. `next-frontend-config-base/TD-02..05` established `API_URL` as strictly server-only in `lib/env.ts` (no public backend URL and no internal self-origin env var), while `compose.yaml` maps host `:3001` to container `:3000`. In Client Components, relative `fetch("/api/...")` hits same-origin BFF Route Handlers automatically with browser cookies; in RSCs running on Node.js, however, relative `fetch("/api/...")` throws `ERR_INVALID_URL` and `http://localhost:3001` fails inside the container.

**Options:**

### Option A: Server-only `nestClient` shared by BFF Route Handlers & RSCs + browser `bffClient` for Client Components

- Guards the upstream `API_URL` client (`lib/api/nest-client.ts`, forwarding auth tokens from `await cookies()`) with `import "server-only"`, allowing **both** BFF Route Handlers (`app/api/**`) and RSCs/server data functions (including `"use cache"` / `"use cache: private"` helpers) to call `nestjs-api` directly on the server. Client Components exclusively import `lib/api/bff-client.ts` (`baseUrl: "/api"`), sharing the exact same TD-03 domain types.
- **Pros:** Eliminates redundant Node-to-Node loopback HTTP hops and manual `Cookie` header re-serialization in RSCs; works natively with Next.js 16.5 `"use cache"` / `"use cache: private"` and existing `lib/env.ts` (`API_URL` only, no port `3000` vs `3001` mismatch); `import "server-only"` enforces a compile-time Turbopack build error if `"use client"` code imports `nestClient`.
- **Cons:** Server-side payload shaping or token-refresh logic needed by both an RSC and a Route Handler must live in a shared `lib/api/server/*` helper rather than inline inside `app/api/**/route.ts`.

### Option B: Mandatory HTTP routing through `/api/**` BFF Route Handlers for both RSCs and Client Components

- Routes all RSC data fetches as well as Client Component fetches over HTTP through `app/api/**/route.ts`: Client Components use relative `/api/**`, while RSCs call `${env.INTERNAL_APP_URL}/api/**` (adding `INTERNAL_APP_URL=http://localhost:3000` to `lib/env.ts` and manually forwarding incoming `cookies()` headers).
- **Pros:** Centralizes 100% of cookie rotation, header injection, and response transformation inside `app/api/**/route.ts` with a single runtime execution path.
- **Cons:** Adds an extra loopback HTTP hop + JSON serialization pass on every SSR/RSC request; requires adding `INTERNAL_APP_URL` to `lib/env.ts`/`.env.example`/`.env.test`; silently drops user sessions whenever an RSC forgets to serialize `cookies()` onto the loopback request; complicates Vitest/MSW mocking with nested `/api/*` → `API_URL` hops.

### Option C: Direct in-process Route Handler invocation from RSCs + HTTP `/api/**` for Client Components

- Client Components call `/api/**` over HTTP via `bffClient`, while RSCs import `GET`/`POST` functions directly from `@/app/api/.../route`, construct a synthetic `NextRequest`, and parse `await response.json()` using TD-03's shared types.
- **Pros:** Reuses `route.ts` logic without a network loopback hop or a new `INTERNAL_APP_URL` environment variable.
- **Cons:** Constructing synthetic `NextRequest` URLs/headers and deserializing `NextResponse.json()` payloads inside RSCs is brittle, bypasses idiomatic Next.js 16.5 `"use cache"` function boundaries, and couples UI page trees directly to HTTP transport adapters.

**Recommendation:** Option A (Server-only `nestClient` for BFF Route Handlers and RSCs + browser `bffClient` on `/api` for Client Components, sharing TD-03's contract types) — Aligns with Next.js 16.5's `cacheComponents: true` data-access model and existing `lib/env.ts` (`API_URL` only), avoiding container loopback port pitfalls, double serialization, and manual cookie proxying while enforcing compile-time `server-only` isolation.

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** server-only

---

## TD-05: Schema-Driven MSW Mocking Strategy ("Frente 3" Integration)

**Scope:** Frontend

**Trigger:** Need to guarantee that MSW (`msw/node`) mocks in Vitest integration suites stay strictly type-checked against the same OpenAPI schema across both BFF-to-NestJS and Component-to-BFF test layers.

**Context:** Depends on TD-01, TD-02, and TD-03. Per `next-frontend/AGENTS.md` and `testing-guide-next-frontend`, Vitest runs completely offline inside the `next-frontend` container (`volumes: - .:/home/node/app`, where both the local `openapi.json` copy and `lib/api/schema.d.ts` reside) and uses `msw/node` across two test boundaries: BFF Route Handler suites (`app/api/**/__tests__/*.integration-spec.ts` hitting `${API_URL}/...`) and Client Component/Page suites (`components/**/__tests__/*.integration-spec.tsx` hitting `/api/...`).

**Options:**

### Option A: `openapi-msw` (`createOpenApiHttp`) consuming `paths` and `BffPaths` over `msw/node`

- Wraps `msw` with `openapi-msw` (`^2.1.0`, devDependency) to expose two typed handler factories in `mocks/`: `nestHttp = createOpenApiHttp<paths>({ baseUrl: TEST_API_URL })` for BFF Route Handler specs and `bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" })` for Client Component specs, with `http.untyped` available for fault-injection tests.
- **Pros:** Compile-time verification of route existence, HTTP method, `{param}` → `:param` path conversion, `query` params, `request.json()`, and per-status payloads (`response(204).empty()`, `response(200).json(...)`, `response(401).json(errorDto)`) across **both** NestJS and BFF mock layers; zero extra codegen files; deterministic handwritten fixtures; works offline inside the container from `lib/api/schema.d.ts`.
- **Cons:** Adds one lightweight devDependency (`openapi-msw`) whose peer dependency on `msw` must be version-aligned during the Frente 3 test bootstrap (e.g., `msw@^2.10.5` matching `testing-guide-next-frontend`'s `onUnhandledRequest: "error"` setup, or verified MSW v3 peer support before upgrading).

### Option B: Vanilla `msw` handlers (`http.<method><Params, ReqBody, ResBody>`) with manual `schema.d.ts` generics

- Uses `msw` directly without a wrapper, extracting `components["schemas"][...]` and `operations[...]` types from `lib/api/schema.d.ts` (and `BffPaths`) to annotate individual `http.get` / `http.post` resolvers and `HttpResponse.json()` payloads manually.
- **Pros:** Zero wrapper dependency over `msw` — immune to third-party peer-dependency lag across MSW v2/v3 upgrades and directly matches raw MSW documentation.
- **Cons:** Does **not** validate URL path strings or HTTP methods against `openapi.json` at compile time (a mistyped `${TEST_API_URL}/auth/signin` or stale route compiles cleanly and fails only at runtime), requires manual `{id}` → `:id` translation, and does not enforce status-code-to-body pairing (`204` vs `200` vs `ErrorResponseDto`).

### Option C: Codegen-emitted MSW + Faker handlers (`Orval`, `Kubb`, or `@hey-api/openapi-ts` `msw` plugin)

- Generates static `.msw.ts` / `msw.gen.ts` handler factories (and optional `@faker-js/faker` payload builders) for every NestJS operation during OpenAPI codegen.
- **Pros:** Auto-scaffolds baseline upstream NestJS mock handlers as endpoints multiply across Phases 03–07 without writing default resolvers by hand.
- **Cons:** Requires adopting a full codegen framework in TD-01 (replacing `openapi-typescript`) or running a redundant second generator; covers only upstream NestJS `openapi.json` paths (leaving adapted `/api/**` BFF routes untyped in component tests); Faker-generated random values hurt deterministic assertions.

### Option D: Runtime OpenAPI document parsing via `@msw/source/open-api` (`fromOpenApi`)

- Uses `@msw/source/open-api` at Vitest startup (`await fromOpenApi(localSpec)`) to read `next-frontend/`'s local `openapi.json` copy inside the container and synthesize default MSW handlers dynamically from embedded `example` / `examples` metadata.
- **Pros:** Official `@mswjs` ecosystem package that turns the local `openapi.json` response examples directly into working baseline mocks inside the container without extra mock codegen.
- **Cons:** Provides no static TypeScript compile-time inference or status/payload validation on `server.use(...)` per-test overrides, adds async OpenAPI parsing overhead during Vitest `setupFiles` initialization, and does not type BFF-adapted `/api/**` routes.

**Recommendation:** Option A (`openapi-msw` `createOpenApiHttp` over `msw/node` for both `paths` and `BffPaths`) — Enforces compile-time URL, method, parameter, status-code, and `ErrorResponseDto` contract safety across both BFF (`API_URL`) and Client Component (`/api`) Vitest suites directly from `lib/api/schema.d.ts` with deterministic fixtures, zero extra codegen artifacts, and full container offline isolation.

**Decision:** Option A

**Renders in:** frontend-runtime

**Libraries:** openapi-msw, msw

---

## Decisions Summary

| ID    | Scope     | Decision                                                           | Recommendation                                                                                                    | Choice      |
| ----- | --------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ----------- |
| TD-01 | Frontend  | OpenAPI Codegen & Typed HTTP Client Tooling                        | Option A (`openapi-typescript` `.d.ts` + `openapi-fetch` generic client)                                          | Option A    |
| TD-02 | Repo-wide | Local OpenAPI Spec Copy & Codegen Execution Lifecycle              | Option A (Committed local `openapi.json` copy + committed `lib/api/schema.d.ts` + container `api:types` + CI sync gate) | Option A    |
| TD-03 | Frontend  | BFF Route Handler ↔ Component Contract Sharing & Re-Export Strategy | Option A (Domain `export type` aliases in `lib/api/contracts/*.ts` + derived `BffPaths` schema map)               | Option A (adapted: `lib/api/contracts.ts` barrel + `BffPaths`) |
| TD-04 | Frontend  | RSC vs Client Component Transport Boundary & Client Isolation      | Option A (Server-only `nestClient` for BFF & RSCs + browser `bffClient` on `/api` for Client Components)          | Option A    |
| TD-05 | Frontend  | Schema-Driven MSW Mocking Strategy ("Frente 3" Integration)        | Option A (`openapi-msw` `createOpenApiHttp` over `msw/node` for both upstream `paths` and `BffPaths`)             | Option A    |
