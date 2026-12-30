---
kind: task
name: task-next-frontend-msw-foundation
sources_mtime:
  docs/decisions/technical-decisions-next-frontend-msw-foundation.md: "2026-12-29 20:23:09.372648008 -0300"
  docs/decisions/technical-decisions-next-frontend-config-base.md: "2026-12-29 13:22:26.034449126 -0300"
  docs/decisions/technical-decisions-next-frontend-openapi-typing.md: "2026-12-29 13:22:26.034449126 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 10:06:41.364928161 -0300"
  .agents/skills/testing-guide-next-frontend/SKILL.md: "2026-12-24 15:59:11.310466798 -0300"
---

# task-next-frontend-msw-foundation — Context

## Scope

Vitest + MSW foundation architecture for next-frontend (vitest@4.1.12 + msw@2.15.0 + openapi-msw@2.1.1): runtime targets, dual-environment (node vs jsdom) env/URL/fetch binding contract, baseline OpenAPI handler & auth-guard policy, domain fixture/error/fault organization (with opt-in locally-seeded faker for future bulk collections), and Vitest + MSW server lifecycle & concurrency contract.

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries | Renders in |
|-----|--------|-------|-------|--------|----------|-----------|------------|
| next-frontend-msw-foundation/TD-01 | ad-hoc | Frontend | MSW Runtime Targets & Local Dev / Browser Mocking Scope | decided | A | msw | frontend-runtime |
| next-frontend-msw-foundation/TD-02 | ad-hoc | Frontend | Dual-Env (`node` vs `jsdom`) URL, Env & `fetch` Binding | decided | A | openapi-msw, openapi-fetch | frontend-runtime |
| next-frontend-msw-foundation/TD-03 | ad-hoc | Frontend | Baseline Handlers Policy, OpenAPI Coverage & Auth Guard | decided | A | openapi-msw, msw | frontend-runtime |
| next-frontend-msw-foundation/TD-04 | ad-hoc | Frontend | Mock Data Architecture, Domain Org & Error/Fault Strategy | decided | A | openapi-msw, msw | frontend-runtime |
| next-frontend-msw-foundation/TD-05 | ad-hoc | Frontend | Vitest + MSW Server Lifecycle Contract & Concurrency Isolation | decided | A | msw, vitest, @testing-library/react, @testing-library/jest-dom, @vitejs/plugin-react, @next/env | frontend-runtime |

_Source files:_

- next-frontend-msw-foundation — `docs/decisions/technical-decisions-next-frontend-msw-foundation.md` (scope_type: ad-hoc, related_phases: [])

## Decisions Detail

### next-frontend-msw-foundation/TD-01

**Recommendation:** Preserves the minimal `lib/env.ts` contract (`next-frontend-config-base/TD-05`) and zero-bundle-leak production/dev surface without maintaining `public/mockServiceWorker.js` or a fragile `instrumentation.ts` dev hook, trading browser-only `next dev` offline prototyping for clean separation between Vitest+MSW offline tests and Playwright full-stack E2E.
**Renders in:** frontend-runtime
**Libraries:** msw

### next-frontend-msw-foundation/TD-02

**Recommendation:** Eliminates all three `jsdom`/`node` crashes while keeping `lib/env.ts`'s client-access protection intact, preserving the `mocks/http.ts` barrel from `next-frontend-openapi-typing/TD-05`, and guaranteeing `bffClient` singletons never bypass `server.listen()`.
**Renders in:** frontend-runtime
**Libraries:** openapi-msw, openapi-fetch

### next-frontend-msw-foundation/TD-03

**Recommendation:** Turns `mocks/` into a complete compile-time OpenAPI drift canary (`/` + all 9 `/auth/*` endpoints verified immediately by `tsc --noEmit`) and catches missing BFF Bearer-token forwarding automatically, trading strict unhandled-error traps on public baseline endpoints for ergonomic multi-component integration tests aligned with `testing-guide-next-frontend`.
**Renders in:** frontend-runtime
**Libraries:** openapi-msw, msw

### next-frontend-msw-foundation/TD-04

**Recommendation:** Guarantees zero cross-test state leakage and zero extra dependencies while scaling cleanly across Phases 02–07 and S3/MinIO external mocks, trading automatic in-memory CRUD mutation (better verified end-to-end in Playwright against real PostgreSQL) for predictable, self-contained `server.use(...)` overrides.
**Renders in:** frontend-runtime
**Libraries:** openapi-msw, msw

### next-frontend-msw-foundation/TD-05

**Recommendation:** Wires a working offline Vitest + MSW runner (`npm test` exit `0`) across both `jsdom` and `@vitest-environment node`, blocking unintended network I/O across unit and integration suites without per-test wrapper ceremony.
**Renders in:** frontend-runtime
**Libraries:** msw, vitest, @testing-library/react, @testing-library/jest-dom, @vitejs/plugin-react, @next/env

## Inherited Decisions Detail

### auth-backend/TD-01

**Recommendation:** For a greenfield project in 2026, Argon2id is the OWASP-recommended choice. The native build dependency is a one-time Docker setup cost. The project has no legacy constraints favoring bcrypt. OWASP minimum: 19MiB memory, 2 iterations.
**Libraries:** argon2

### auth-backend/TD-02

**Recommendation:** The project plan includes only email/password auth for now, but the plugin architecture costs little and future phases may add social login. Aligns with official NestJS docs, making onboarding and maintenance easier.
**Libraries:** @nestjs/jwt

### auth-backend/TD-03

**Recommendation:** Provides the strongest security model with automatic theft detection. The DB write overhead is acceptable for a video platform (auth refresh is infrequent vs. video operations). PostgreSQL is already in the stack, so no new infrastructure needed. Race conditions can be mitigated with a short grace period for the old token.
**Libraries:** —

### auth-backend/TD-04

**Recommendation:** Revocability is important: when a user requests a new password reset, previous tokens should be invalidated. The DB table is trivial to implement, and the tokens table can also serve future needs (e.g., API keys). Keeps email tokens decoupled from the JWT auth system.
**Libraries:** —

### auth-backend/TD-05

**Recommendation:** Best NestJS integration with minimal boilerplate. Supports SMTP (matching the architecture diagram), works with MailHog/Mailpit for local development without external dependencies, and scales to any SMTP provider in production. Template engine support (Handlebars) simplifies email formatting. No vendor lock-in.
**Libraries:** @nestjs-modules/mailer, handlebars

### auth-backend/TD-06

**Recommendation:** This is a backend-only project (no shared schemas with frontend), so Zod's single-source-of-truth advantage is less impactful. class-validator is the documented NestJS approach, and the project already uses decorators extensively (TypeORM entities, NestJS DI). Fewer integration surprises with NestJS 11.
**Libraries:** class-validator, class-transformer

### auth-backend/TD-07

**Recommendation:** Provides machine-readable error codes that the Next.js frontend can switch on, without the overhead of RFC 9457's URI-based type system. The project is single-consumer (first-party frontend), so a simple `{ statusCode, error, message }` format with domain codes balances clarity and simplicity. The custom filter cost is low — two small files.
**Libraries:** —

### auth-backend/TD-08

**Recommendation:** Native NestJS integration is decisive: the guard system allows scoping rate limiting to `AuthModule` only via module-level `APP_GUARD`, with `@SkipThrottle()` for exemptions. The project is single-instance with no distributed requirements, so in-memory storage is sufficient. Using express-rate-limit would bypass NestJS's DI and guard lifecycle for no clear benefit.
**Libraries:** @nestjs/throttler

### auth-backend/TD-09

**Recommendation:** Since DB lookup is mandatory (TD-03), JWT signature adds no security value. Opaque tokens are shorter, leak no data, and are simpler to generate.
**Libraries:** @nestjs/jwt

### auth-backend/TD-10

**Recommendation:** Balances clean URL slugs derived from the email prefix with guaranteed `varchar(50)` bounds, resilient registration for edge-case email prefixes, clean avoidance of avoidable unique-constraint errors via indexed pre-check, and race-safe recovery via PostgreSQL unique constraints.
**Libraries:** —

### auth-backend/TD-11

**Recommendation:** Better HTTP semantics and token privacy once the frontend exists; Option A is pragmatic when direct browser-link confirmation against the API is desired before the frontend is built.
**Libraries:** —

### next-frontend-config-base/TD-01

**Recommendation:** Provides static `z.infer` type safety, Standard Schema v1 support, and negligible client bundle cost (`5.36 KB` gzip / `1.88 KB` `zod/mini`) while aligning with Next.js 16 form/BFF ecosystems and an already-installed transitive `zod@4.6.7`, trading superficial library uniformity with backend `Joi`/`class-validator` (whose cross-layer types are already synced via `openapi-typescript` per `openapi-docs-nestjs/TD-05`) for idiomatic React/Next.js ergonomics.
**Renders in:** frontend-runtime
**Libraries:** zod

### next-frontend-config-base/TD-02

**Recommendation:** Gains **compile-time** Turbopack rejection of server-config leaks into `"use client"` trees and non-frozen dynamic server reads compatible with `next.config.ts`'s `cacheComponents: true` and Vitest `vi.stubEnv`, trading `@t3-oss/env-nextjs`'s single-import Proxy convenience for ~40 lines of explicit schema validation and static `NEXT_PUBLIC_*` `satisfies` mapping.
**Renders in:** frontend-runtime
**Libraries:** @t3-oss/env-nextjs

### next-frontend-config-base/TD-03

**Recommendation:** Mirrors `nestjs-project/`'s proven `base-setup/TD-03` lockstep pattern and `next-frontend/AGENTS.md`'s centralized `lib/` rule, gaining domain isolation and self-documenting `.server.ts`/`.public.ts` import boundaries across Phases 02–07 at the minor cost of a few small files upfront.
**Renders in:** frontend-runtime
**Libraries:** —

### next-frontend-config-base/TD-04

**Recommendation:** Delivers fail-fast boot validation matching NestJS `ConfigModule.forRoot()` without breaking multi-environment Docker builds or `cacheComponents: true` runtime reads, while aligning Vitest/MSW `.env*` loading with Next.js's native `@next/env@16.5.0` loader.
**Renders in:** frontend-runtime
**Libraries:** @next/env

### next-frontend-config-base/TD-05

**Recommendation:** Exercises both the `server-only` and `NEXT_PUBLIC_*` validation pipelines immediately while enforcing the BFF architecture (`Components → /api/* → API_URL`) by construction, deferring public media/upload origins (`NEXT_PUBLIC_STORAGE_URL` or `NEXT_PUBLIC_API_URL`) until Phase 03's upload/streaming protocol is decided.
**Renders in:** frontend-runtime
**Libraries:** —

### next-frontend-openapi-typing/TD-01

**Recommendation:** Builds directly on the already-installed `openapi-typescript@7.13.0` (`openapi-docs-nestjs/TD-05`) with zero generated runtime JS churn while gaining compile-time path/query/body checking and `{ data, error, response }` `ErrorResponseDto` narrowing over native `fetch`, avoiding custom generic plumbing (Option B) and multi-file runtime SDK generators (Options C and D).
**Renders in:** frontend-runtime
**Libraries:** openapi-typescript, openapi-fetch

### next-frontend-openapi-typing/TD-02

**Recommendation:** Eliminates the host-only `api:types` exception so all commands run inside Docker against the local `openapi.json` copy, while preserving instant container `typecheck`/`build`/`test` runs, immediate IDE readiness on clean checkouts, and auditable TypeScript contract diffs in PRs.
**Libraries:** —

### next-frontend-openapi-typing/TD-03

**Recommendation:** Keeps `lib/api/schema.d.ts` as the single DTO and `ErrorResponseDto` source across both layers while accurately typing `httpOnly` cookie transformations and restricting Layer (b) calls to actually implemented `/api/**` Route Handlers.
**Renders in:** frontend-runtime
**Libraries:** —

### next-frontend-openapi-typing/TD-04

**Recommendation:** Aligns with Next.js 16.5's `cacheComponents: true` data-access model and existing `lib/env.ts` (`API_URL` only), avoiding container loopback port pitfalls, double serialization, and manual cookie proxying while enforcing compile-time `server-only` isolation.
**Renders in:** frontend-runtime
**Libraries:** server-only

### next-frontend-openapi-typing/TD-05

**Recommendation:** Enforces compile-time URL, method, parameter, status-code, and `ErrorResponseDto` contract safety across both BFF (`API_URL`) and Client Component (`/api`) Vitest suites directly from `lib/api/schema.d.ts` with deterministic fixtures, zero extra codegen artifacts, and full container offline isolation.
**Renders in:** frontend-runtime
**Libraries:** openapi-msw, msw

## Inherited Conventions

- Backend config uses `@nestjs/config` with namespaced `registerAs(name, () => ({...}))` factories — one file per domain in `src/config/`... _(from phase 02)_
- Env variables are validated at startup by a Joi schema in `src/config/env.validation.ts` (`allowUnknown: true, abortEarly: false`)... _(from phase 02)_
- Config is injected via `ConfigType<typeof xxxConfig>` + `@Inject(xxxConfig.KEY)`; factories are also plain functions for CLI scripts... _(from phase 02)_
- `src/database/data-source.ts` loads `.env` via `import 'dotenv/config'` and calls `databaseConfig()` directly. _(from phase 01)_
- Database connection parameters come from `databaseConfig` as single source of truth — never duplicated across `AppModule` and `data-source.ts`... _(from phase 02)_
- `TypeOrmModule.forRootAsync` injects `databaseConfig.KEY` with `autoLoadEntities: true` and `synchronize: false`. _(from phase 01)_

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

## UI Inventory

_Frontend-runtime only — no screen inventory needed for this phase.
Run /screen-inventory next-frontend-msw-foundation if a UI surface is added in a future revision._

## Non-UI / Deferred Capabilities

_None._

## Testing Requirements

### next-frontend

| Artifact type | Required layers |
|---------------|-----------------|
| **Page** — sync RSC, static (not a critical flow) | None (skip isolated unit test) |
| **Page** — sync RSC composing interactive client UI | Test client child (`*.spec.tsx`) + Page Integration (`*.integration-spec.tsx`) and/or `tests/*.e2e-spec.ts` |
| **Page** — `async` RSC (`await fetch`, `<Suspense>`, `"use cache"`) | `tests/*.e2e-spec.ts` only — Vitest cannot render `async` RSCs |
| **Layout** (`app/**/layout.tsx`) | None if static shell; `tests/*.e2e-spec.ts` when it adds auth gates or conditional chrome |
| **Client component** (`"use client"`, callbacks/props only) | `*.spec.tsx` (RTL + `userEvent`, mock `next/navigation` if used) |
| **Client component** (`"use client"`, orchestrates `fetch`/BFF) | `*.integration-spec.tsx` (RTL + `userEvent` + MSW) + E2E for critical flows |
| **Feature component** (`components/<feature>/*.tsx`, server, stateless) | Skip unit — covered transitively via consumers / E2E |
| **UI primitive** (`components/ui/*.tsx`) | Skip stock `cva` wrappers; `*.spec.tsx` only for custom behavioral/a11y branching |
| **Custom SVG icon** (`components/icons/*.tsx`) | None |
| **Utility / config / API helper** (`lib/**/*.ts`) | `*.spec.ts` for branching/configured-lib contracts; `*.integration-spec.ts` (MSW) if it calls `fetch` |
| **Custom hook** (`hooks/*.ts`) | `*.spec.ts(x)` via `renderHook` (+ MSW if hook fetches) |
| **BFF Route Handler** (`app/api/**/route.ts`) | `*.integration-spec.ts` with `msw/node` (`@vitest-environment node`) + `*.spec.ts` if pure helper extracted |
| **Future types** (`proxy.ts`, Server Actions, `error.tsx`, `loading.tsx`, `not-found.tsx`) | Depends on artifact — see proactive recipes in `artifacts/future-types.md` |
