---
scope_type: ad-hoc
related_phases: []
status: decided
date: 2026-12-26
scope_description: "Environment variable configuration and validation foundation for next-frontend (Next.js 16.5): schema validation library, NEXT_PUBLIC_* vs server-only boundary, domain namespace organization, build vs runtime validation lifecycle under cacheComponents, and baseline variable contract."
---

# Technical Decisions — Frontend Environment Configuration & Validation Foundation (Next.js)

_Subprojects in scope:_

- `next-frontend/` — Next.js `16.5.0` (`react@19.3.1`, TypeScript `5.9.3`, `cacheComponents: true`) frontend already scaffolded on disk with `compose.yaml` (`3001:3000`), App Router, and `lib/api/schema.d.ts`, but lacking a typed `process.env` configuration layer, validation schema, and `.env.example`; owns `TD-01` through `TD-05`.
- `nestjs-project/` — Referenced strictly as the architectural baseline from `phase-01-base-setup` (`@nestjs/config` + `Joi` + namespaced `registerAs` factories) and `phase-02-auth-backend` (`class-validator` + `class-transformer` DTOs); no backend changes or open backend decisions exist in this scope.

---

## TD-01: Environment Variable Schema Validation Library

**Scope:** Frontend

**Trigger:** Need to choose the schema validation library for `next-frontend/` environment variables while checking alignment with the validation stack already decided for `nestjs-project/`.

**Context:** Verification of prior decisions confirms that `nestjs-project/` uses **Joi** (`joi@^17.13.9`) for startup env validation (`base-setup/TD-02`) and **`class-validator` + `class-transformer`** for HTTP request DTOs (`auth-backend/TD-06`) — neither Zod nor Valibot is installed in the backend. In `next-frontend/` (`next@16.5.0`, Turbopack, TypeScript `5.9.3`), however, `NEXT_PUBLIC_*` schemas can enter client bundles, static TypeScript type inference from schemas eliminates duplicate interfaces, and the chosen validator sets the frontend validation paradigm for upcoming BFF routes and React 19 forms (`zod@4.6.7` is already present transitively in `next-frontend/node_modules`).

**Options:**

### Option A: Zod v4 (`zod`, with `zod/mini` subpath available)

- Declares `zod` (`^4.6.7`) as a direct dependency in `next-frontend/package.json` to define typed schemas (`z.object`, `z.url()`, `z.enum()`, `z.coerce.number()`) with automatic static inference (`z.infer<typeof schema>`) and Standard Schema v1 compliance. Client-imported schemas can optionally import `"zod/mini"` (`~1.88 KB` gzip vs `~5.36 KB` gzip for full Zod 4).
- **Pros:** Single source of truth for runtime validation and TypeScript types (`z.infer`); dramatic v4 bundle reduction over Zod 3 (`~5.36 KB` / `~1.88 KB` mini); first-class compatibility with `@t3-oss/env-nextjs`, React Hook Form resolvers, and Next.js Server Actions; version `4.6.7` is already in `next-frontend/node_modules`.
- **Cons:** Introduces a different validation library on the frontend than `nestjs-project/`'s `Joi` + `class-validator` pair (acceptable because OpenAPI codegen in `openapi-docs-nestjs/TD-05` handles cross-layer DTO contract sync rather than shared runtime validator code).

### Option B: Valibot (`valibot`)

- Uses Valibot's modular, function-piped schema API (`v.object`, `v.pipe(v.string(), v.url())`, `v.picklist`, `v.InferOutput<>`) with Standard Schema v1 support to validate server and client environment schemas.
- **Pros:** Fully tree-shakable functional design (~1 KB gzip for small env schemas), zero dependencies, strong TypeScript inference, and native Standard Schema v1 support.
- **Cons:** Smaller ecosystem footprint in Next.js/shadcn tooling compared to Zod, introduces a brand-new dependency not present in `node_modules`, and saves only ~1–4 KB gzipped over Zod v4 / `zod/mini`.

### Option C: Backend validator parity (`joi` or `class-validator` + `class-transformer`)

- Reuses either `joi` (matching `base-setup/TD-02`) or decorator-based `class-validator` + `class-transformer` classes (matching `auth-backend/TD-06`) inside `next-frontend/`.
- **Pros:** Keeps one validation library across `nestjs-project/` and `next-frontend/` without introducing a new schema DSL to the monorepo.
- **Cons:** `joi` (~250 KB, Node-centric) lacks automatic TypeScript type inference and bloats browser bundles if imported for `NEXT_PUBLIC_*` schemas; `class-validator` requires `reflect-metadata` and experimental decorator transforms that clash with idiomatic Next.js 16 / React 19 functional modules and tree-shaking.

**Recommendation:** Option A (Zod v4) — Provides static `z.infer` type safety, Standard Schema v1 support, and negligible client bundle cost (`5.36 KB` gzip / `1.88 KB` `zod/mini`) while aligning with Next.js 16 form/BFF ecosystems and an already-installed transitive `zod@4.6.7`, trading superficial library uniformity with backend `Joi`/`class-validator` (whose cross-layer types are already synced via `openapi-typescript` per `openapi-docs-nestjs/TD-05`) for idiomatic React/Next.js ergonomics.

**Decision:** Option A

**Renders in:** frontend-runtime
**Libraries:** zod

---

## TD-02: Configuration Wrapper & `NEXT_PUBLIC_*` vs Server-Only Boundary

**Scope:** Frontend

**Trigger:** Need to enforce a strict boundary between server-only environment variables and browser-inlined `NEXT_PUBLIC_*` variables across Server Components, Route Handlers, and Client Components.

**Context:** Depends on TD-01. Next.js `16.5.0` only exposes non-`NEXT_PUBLIC_` variables in the Node.js environment, whereas `NEXT_PUBLIC_*` variables are AST-inlined into client bundles at build time **only** when accessed via static dot notation (`process.env.NEXT_PUBLIC_FOO`, never `process.env[key]` or `const env = process.env`). The wrapper choice determines whether accidental imports of server config into `"use client"` trees fail at compile time or at runtime, and how `process.env` reads behave under `cacheComponents: true`.

**Options:**

### Option A: Custom split modules with `import "server-only"` + static `NEXT_PUBLIC_*` mapping

- Separates server configuration modules (guarded with `import "server-only"` from the `server-only` package) from public/browser configuration modules (unguarded, feeding literal `{ NEXT_PUBLIC_...: process.env.NEXT_PUBLIC_... }` objects checked at compile time via `satisfies` into the TD-01 validator). Server Components and Route Handlers can import both; Client Components can only import public config modules.
- **Pros:** Enforces **compile-time** bundler failures in Next.js/Turbopack whenever a `"use client"` component transitively imports server config (stronger than a runtime Proxy trap); avoids freezing server `process.env` in an eager module-load singleton under `cacheComponents: true`; makes Vitest `vi.stubEnv` testing straightforward without wrapper internals.
- **Cons:** Splits imports across server vs public config entrypoints rather than one unified `env` object, requires ~40 lines of custom parsing/empty-string normalization code, and requires aliasing/handling `server-only` in Vitest `jsdom` suites.

### Option B: `@t3-oss/env-nextjs` (`createEnv` Proxy with `server`, `client`, and `experimental__runtimeEnv`)

- Uses `@t3-oss/env-nextjs` (`createEnv`) with Standard Schema (`zod`/`valibot`) to declare `server`, `client` (type-checked for the `NEXT_PUBLIC_` prefix), `shared` (`NODE_ENV`), and `experimental__runtimeEnv` (explicit static `process.env.NEXT_PUBLIC_*` destructuring), exporting a single Proxy-guarded `env` object.
- **Pros:** Purpose-built Next.js wrapper with compile-time verification that every `client` key starts with `NEXT_PUBLIC_` and appears in `experimental__runtimeEnv`; built-in `emptyStringAsUndefined` and `skipValidation` flags; single `env` import usable in both server and client files without crashing client bundle evaluation on import.
- **Cons:** Catches client reads of server keys (`env.API_URL` in `"use client"`) at **runtime** via Proxy `onInvalidAccess` instead of a compile-time `server-only` module-graph error; evaluates and caches `createEnv` eagerly on first server import (requiring extra care under `cacheComponents: true` and `vi.resetModules()` in Vitest tests); outputs flat `UPPER_SNAKE_CASE` keys natively.

### Option C: `next.config.ts` `env` inlining or unguarded `process.env` helper getters

- Maps variables through `nextConfig.env` or lightweight `getEnv(key)` helper functions reading `process.env[key]` without `server-only` guards or `createEnv` separation.
- **Pros:** Zero external packages (`server-only` or `@t3-oss/env-nextjs`) and minimal upfront boilerplate.
- **Cons:** `nextConfig.env` bakes values into bundles at build time (breaking server secret isolation and multi-environment Docker image promotion), while dynamic `process.env[key]` getters break Next.js AST replacement for `NEXT_PUBLIC_*` in Client Components (evaluating to `undefined` in the browser).

**Recommendation:** Option A (Custom split modules with `import "server-only"` + static `NEXT_PUBLIC_*` mapping) — Gains **compile-time** Turbopack rejection of server-config leaks into `"use client"` trees and non-frozen dynamic server reads compatible with `next.config.ts`'s `cacheComponents: true` and Vitest `vi.stubEnv`, trading `@t3-oss/env-nextjs`'s single-import Proxy convenience for ~40 lines of explicit schema validation and static `NEXT_PUBLIC_*` `satisfies` mapping.

**Decision:** Option B

**Renders in:** frontend-runtime
**Libraries:** @t3-oss/env-nextjs

---

## TD-03: Configuration Organization & Namespace Structure

**Scope:** Frontend

**Trigger:** Need to mirror `nestjs-project/`'s modular configuration organization (`base-setup/TD-03`) in `next-frontend/` as phases add auth/BFF, storage, and upload settings.

**Context:** Depends on TD-01 and TD-02. In `nestjs-project/`, `base-setup/TD-03` rejected a single flat config object in favor of centralized startup validation (`src/config/env.validation.ts`) paired with domain-grouped `registerAs` namespaces (`app.config.ts`, `database.config.ts`, `auth.config.ts`, `mail.config.ts`, `swagger.config.ts`) governed by a lockstep checklist. `next-frontend/` has no DI container, so its organization must adapt domain namespacing to plain TypeScript modules while respecting TD-02's server-only vs public split across Phases 02–07.

**Options:**

### Option A: Centralized `env.validation.ts` + domain-namespaced config modules in `lib/config/`

- Centralizes raw `process.env` schemas (`publicEnvSchema` + `serverEnvSchema`, with empty-string normalization and formatted error reporting) in `lib/config/env.validation.ts`, and exposes typed camelCase domain modules per concern — e.g., `lib/config/app.public.ts` (browser-safe app metadata/URLs) and `lib/config/api.server.ts` (`import "server-only"`, upstream NestJS BFF settings), scaling to `storage.public.ts`, etc. in future phases.
- **Pros:** Direct architectural symmetry with `nestjs-project/src/config/` (same lockstep checklist: validation schema + typed domain namespace + unit spec + `.env.example`); clear domain ownership as Phases 03–07 grow; explicit `.server.ts` vs `.public.ts` file naming makes server/client import safety obvious to humans and AI agents alike.
- **Cons:** Introduces 3–4 small files under `lib/config/` upfront instead of a single file.

### Option B: Single flat `lib/config.ts` (or `lib/env.ts`) module

- Places all schemas, `NEXT_PUBLIC_*` mappings, and exported properties (`apiUrl`, `publicAppUrl`, etc., or raw `UPPER_SNAKE_CASE` keys) in one file (or two flat files `lib/env.server.ts` and `lib/env.public.ts` without domain grouping).
- **Pros:** Fewer files to navigate initially while the variable count is small (3–4 variables in the baseline foundation).
- **Cons:** Grows into a monolithic catch-all across Phases 02–07 (BFF timeouts/cookies, MinIO/S3 public streaming URLs, 10GB upload chunk thresholds, feature flags), losing domain boundaries and diverging from `base-setup/TD-03`.

### Option C: Feature-colocated schemas (`app/api/<feature>/config.ts`, `components/<feature>/config.ts`)

- Each feature directory defines and parses its own slice of `process.env` locally without a shared `lib/config/` registry.
- **Pros:** High local cohesion inside self-contained feature folders.
- **Cons:** Scatters `process.env` reads across `app/` and `components/` (contradicting `next-frontend/AGENTS.md`'s rule to centralize `process.env` validation in `lib/`), prevents a single startup validation pass from checking all required variables at once, and risks conflicting defaults across features sharing `API_URL`.

**Recommendation:** Option A (Centralized `env.validation.ts` + domain-namespaced `.server.ts` / `.public.ts` modules in `lib/config/`) — Mirrors `nestjs-project/`'s proven `base-setup/TD-03` lockstep pattern and `next-frontend/AGENTS.md`'s centralized `lib/` rule, gaining domain isolation and self-documenting `.server.ts`/`.public.ts` import boundaries across Phases 02–07 at the minor cost of a few small files upfront.

**Decision:** Option B

**Renders in:** frontend-runtime

---

## TD-04: Build-Time vs Runtime Validation Lifecycle & Non-Next Env Loading

**Scope:** Frontend

**Trigger:** Need to coordinate when environment variables are validated and read across `next build`, Next.js server startup (`next dev` / `next start` with `cacheComponents: true`), and standalone test runners (`Vitest` / `MSW`).

**Context:** Depends on TD-02 and TD-03 (analogous to `base-setup/TD-04` for TypeORM CLI). Unlike NestJS's single `AppModule` bootstrap, Next.js `16.5.0` splits execution across build-time bundling/prerendering (`NEXT_PUBLIC_*` values are baked into client JS during `next build`, and `cacheComponents: true` prerenders static App Shells), server runtime startup (`instrumentation.ts` `register()` runs once before serving requests), dynamic request rendering (`await connection()`, `cookies()`, `headers()`, Route Handlers), and external Vitest processes (which do not load `.env*` automatically without `@next/env`).

**Options:**

### Option A: Two-stage validation (`NEXT_PUBLIC_*` in `next.config.ts` + full schema in `instrumentation.ts` `register()`) + dynamic server getters + `@next/env` in Vitest

- Validates `publicEnvSchema` inside `next.config.ts` (guaranteeing `next build` never inlines missing/malformed `NEXT_PUBLIC_*` values into client bundles) and validates both `serverEnvSchema` and `publicEnvSchema` inside root `instrumentation.ts` (`register()` when `NEXT_RUNTIME === "nodejs"`, with an explicit `SKIP_ENV_VALIDATION=true` opt-out only for secretless CI image builds). Server domain namespaces expose callable functions/getters (so RSCs after `await connection()` / `cookies()` / `headers()` and Route Handlers read live runtime `process.env` rather than static-shell build snapshots), and Vitest `setupFiles` invokes `loadEnvConfig(process.cwd())` from `@next/env` (`16.5.0`, already installed transitively).
- **Pros:** Achieves NestJS-style fail-fast startup validation before the server accepts requests (`instrumentation.ts`) AND compile-time protection against broken `NEXT_PUBLIC_*` client bundles (`next.config.ts`); preserves single-Docker-image promotion across environments under `cacheComponents: true`; reuses Next.js's exact `.env.test` → `.env` load order (skipping `.env.local` when `NODE_ENV=test`) in Vitest via `@next/env`.
- **Cons:** Coordinates three integration points (`next.config.ts`, `instrumentation.ts`, and Vitest setup) calling the shared validators in `lib/config/env.validation.ts`.

### Option B: Eager full-schema validation in `next.config.ts` and top-level module constants

- Validates both `serverEnvSchema` and `publicEnvSchema` inside `next.config.ts` and exports pre-parsed constant objects evaluated once when `lib/config/*.ts` modules load.
- **Pros:** Single validation hook (`next.config.ts`) that fails immediately on `next dev`, `next build`, and `next start` without creating `instrumentation.ts`, and allows property access (`apiConfig.baseUrl`) without calling a function.
- **Cons:** Requires all production runtime server variables/secrets to be present during `next build` (breaking secretless CI/Docker image builds unless `SKIP_ENV_VALIDATION` disables `NEXT_PUBLIC_*` checks too), freezes top-level constants during static App Shell prerendering under `cacheComponents: true`, and forces `vi.resetModules()` whenever Vitest tests override env vars with `vi.stubEnv`.

### Option C: Lazy validation on first domain config access (no startup or build hook)

- Runs schema parsing lazily the first time a Route Handler, Server Component, or Client Component accesses a domain config namespace, leaving `next.config.ts` and `instrumentation.ts` untouched.
- **Pros:** Zero framework lifecycle wiring and effortless partial-env execution during isolated scripts or unit tests.
- **Cons:** Loses fail-fast startup safety — invalid server variables surface only when an affected BFF route is hit at runtime, and invalid `NEXT_PUBLIC_*` variables can slip past `next build` if no prerendered route exercises that client module during the build.

**Recommendation:** Option A (Two-stage validation via `next.config.ts` + `instrumentation.ts` `register()`, dynamic server getters, and `@next/env` `loadEnvConfig` for Vitest) — Delivers fail-fast boot validation matching NestJS `ConfigModule.forRoot()` without breaking multi-environment Docker builds or `cacheComponents: true` runtime reads, while aligning Vitest/MSW `.env*` loading with Next.js's native `@next/env@16.5.0` loader.

**Decision:** Option A

**Renders in:** frontend-runtime
**Libraries:** @next/env

---

## TD-05: Baseline Environment Variable Set & API URL Exposure

**Scope:** Frontend

**Trigger:** Need to define the canonical baseline set of environment variable keys, defaults, and server-vs-public visibility for `next-frontend/.env.example` and `lib/config/` in this foundation task.

**Context:** Depends on TD-02 and TD-03. The configuration foundation requires an initial concrete variable contract tested end-to-end across `lib/config/`, `next-frontend/.env.example` (with `!.env.example` whitelisted in `next-frontend/.gitignore`), and unit specs. Because the upcoming OpenAPI/HTTP architecture routes component requests through Next.js BFF Route Handlers (`Components → BFF /api/* → NestJS`), deciding whether the NestJS backend URL is strictly server-only (`API_URL`) or also exposed to the browser (`NEXT_PUBLIC_API_URL`, as mentioned in an example in `next-frontend/AGENTS.md`) establishes a critical cross-component contract before OpenAPI and MSW layers are built.

**Options:**

### Option A: BFF-first minimal baseline (`NODE_ENV`, server-only `API_URL`, and public `NEXT_PUBLIC_APP_URL`)

- Declares `NODE_ENV` (`development | production | test`, default `development`), server-only `API_URL` (URL of `nestjs-api`, defaulting to `http://nestjs-api:3000` per root `AGENTS.md` Docker service-name rules), and public `NEXT_PUBLIC_APP_URL` (browser-facing Next.js origin, `http://localhost:3001` in `.env.example`). Defers any browser-facing backend/storage URL (`NEXT_PUBLIC_STORAGE_URL` or `NEXT_PUBLIC_API_URL`) until Phase 03 decides whether 10GB uploads/streaming target MinIO presigned URLs or `nestjs-api` directly.
- **Pros:** Enforces the BFF boundary by construction — Client Components have no backend origin in public config and must call relative `/api/*` Route Handlers; still exercises and tests both `serverEnvSchema` (`API_URL`) and `publicEnvSchema` (`NEXT_PUBLIC_APP_URL`) from day one; avoids YAGNI variable churn before Phase 03 upload/storage research.
- **Cons:** Requires updating the illustrative `NEXT_PUBLIC_API_URL` mention in `next-frontend/AGENTS.md` (or adding `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_STORAGE_URL` later if Phase 03/05 introduces browser-direct media endpoints).

### Option B: Dual-API-URL baseline (`NODE_ENV`, server-only `API_URL`, public `NEXT_PUBLIC_APP_URL`, and public `NEXT_PUBLIC_API_URL`)

- Includes both server-only `API_URL` (`http://nestjs-api:3000` for container-side BFF/RSC calls) and browser-inlined `NEXT_PUBLIC_API_URL` (`http://localhost:3000` for host-browser calls) alongside `NEXT_PUBLIC_APP_URL` (`http://localhost:3001`) and `NODE_ENV` in the initial foundation.
- **Pros:** Matches the illustrative variable names currently written in `next-frontend/AGENTS.md` without doc edits and pre-provisions a public backend origin in case browser-direct streaming or large-file upload endpoints target `nestjs-api` in Phases 03–05.
- **Cons:** Exposes `NEXT_PUBLIC_API_URL` to every Client Component immediately, inviting accidental direct browser-to-NestJS fetch calls that bypass the BFF Route Handler layer, require CORS configuration, and leak direct backend coupling into UI components.

### Option C: Full-roadmap pre-declared catalog (auth, storage/MinIO, and upload variables upfront)

- Pre-populates `lib/config/` and `next-frontend/.env.example` now with anticipated keys for Phases 02–07 (`API_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_STORAGE_URL`, cookie names, and upload limits).
- **Pros:** Minimizes future additions to `env.validation.ts` and `.env.example` in later phases.
- **Cons:** Locks in speculative variable names and defaults before `auth-frontend` and Phase 03 (10GB upload/MinIO) technical decisions exist, breaking `phase-01-base-setup`'s precedent of declaring only variables actively owned by the current foundation.

**Recommendation:** Option A (BFF-first minimal baseline: `NODE_ENV`, server-only `API_URL`, and public `NEXT_PUBLIC_APP_URL`) — Exercises both the `server-only` and `NEXT_PUBLIC_*` validation pipelines immediately while enforcing the BFF architecture (`Components → /api/* → API_URL`) by construction, deferring public media/upload origins (`NEXT_PUBLIC_STORAGE_URL` or `NEXT_PUBLIC_API_URL`) until Phase 03's upload/streaming protocol is decided.

**Decision:** Option A

**Renders in:** frontend-runtime

---

## Decisions Summary

| ID    | Scope    | Decision                                                            | Recommendation                                                                                                           | Choice      |
| ----- | -------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------- |
| TD-01 | Frontend | Environment Variable Schema Validation Library                      | Option A (Zod v4 — `zod` / `zod/mini`)                                                                                   | Option A    |
| TD-02 | Frontend | Configuration Wrapper & `NEXT_PUBLIC_*` vs Server-Only Boundary     | Option A (Custom split modules with `import "server-only"` + static `NEXT_PUBLIC_*` mapping)                             | Option B    |
| TD-03 | Frontend | Configuration Organization & Namespace Structure                    | Option A (Centralized `env.validation.ts` + domain-namespaced `.server.ts` / `.public.ts` modules in `lib/config/`)      | Option B    |
| TD-04 | Frontend | Build-Time vs Runtime Validation Lifecycle & Non-Next Env Loading   | Option A (Two-stage validation via `next.config.ts` + `instrumentation.ts` `register()`, dynamic getters, `@next/env`)   | Option A    |
| TD-05 | Frontend | Baseline Environment Variable Set & API URL Exposure                | Option A (BFF-first minimal baseline: `NODE_ENV`, server-only `API_URL`, public `NEXT_PUBLIC_APP_URL`)                   | Option A    |
