---
kind: task
name: task-next-frontend-config-base
sources_mtime:
  docs/decisions/technical-decisions-next-frontend-config-base.md: "2026-12-26 15:49:32.187146414 -0300"
  docs/decisions/technical-decisions-base-setup.md: "2026-12-16 10:06:41.364350836 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 10:06:41.361582897 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 10:06:41.364928161 -0300"
  .agents/skills/testing-guide-next-frontend/SKILL.md: "2026-12-24 15:59:11.310466798 -0300"
---

# task-next-frontend-config-base — Context

## Scope

Environment variable configuration and validation foundation for next-frontend (Next.js 16.5): schema validation library, NEXT_PUBLIC_* vs server-only boundary, domain namespace organization, build vs runtime validation lifecycle under cacheComponents, and baseline variable contract.

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries | Renders in |
|-----|--------|-------|-------|--------|----------|-----------|------------|
| next-frontend-config-base/TD-01 | ad-hoc | Frontend | Environment Variable Schema Validation Library | decided | Option A | zod | frontend-runtime |
| next-frontend-config-base/TD-02 | ad-hoc | Frontend | Configuration Wrapper & `NEXT_PUBLIC_*` vs Server-Only… | decided | Option B | @t3-oss/env-nextjs | frontend-runtime |
| next-frontend-config-base/TD-03 | ad-hoc | Frontend | Configuration Organization & Namespace Structure | decided | Option B | — | frontend-runtime |
| next-frontend-config-base/TD-04 | ad-hoc | Frontend | Build-Time vs Runtime Validation Lifecycle & Non-Next Env… | decided | Option A | @next/env | frontend-runtime |
| next-frontend-config-base/TD-05 | ad-hoc | Frontend | Baseline Environment Variable Set & API URL Exposure | decided | Option A | — | frontend-runtime |

_Source files:_

- next-frontend-config-base — `docs/decisions/technical-decisions-next-frontend-config-base.md` (scope_type: ad-hoc, related_phases: [])

## Decisions Detail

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

### base-setup/TD-01

**Recommendation:** Official, core-team-maintained, guaranteed NestJS 11 compatibility. The `registerAs()` factory pattern solves the TypeORM CLI sharing problem: the factory function can be imported as a plain function by `data-source.ts` while also serving as a DI injection token inside NestJS. Building a custom module recreates solved functionality; third-party packages carry maintenance risk.
**Libraries:** @nestjs/config

### base-setup/TD-02

**Recommendation:** First-class integration with `@nestjs/config` via `validationSchema`, requiring zero custom wiring. Handles string-to-number coercion natively. Using a different tool for env validation vs. request validation is reasonable — env config is validated once at startup, DTOs are validated per-request. Zod is elegant but adds a third validation paradigm to the project.
**Libraries:** joi

### base-setup/TD-03

**Recommendation:** The project roadmap explicitly calls for auth, email, and storage in upcoming phases. Namespaced configs provide clear file boundaries per domain, typed injection via `ConfigType<typeof databaseConfig>`, and natural scalability. The `registerAs()` factory is dual-purpose: DI token inside NestJS and plain importable function for `data-source.ts`.
**Libraries:** —

### base-setup/TD-04

**Recommendation:** Natural outcome of choosing `@nestjs/config` with `registerAs`. The factory is already callable by design. `data-source.ts` imports it, calls `dotenv.config()`, then calls the factory. Zero duplication, minimal code, no extra abstraction.
**Libraries:** —

## Inherited Conventions

- Backend config uses `@nestjs/config` with namespaced `registerAs(name, () => ({...}))` factories — one file per domain in `src/config/`... _(from phase 02)_
- Env variables are validated at startup by a Joi schema in `src/config/env.validation.ts` (`allowUnknown: true, abortEarly: false`). _(from phase 02)_
- Config is injected via `ConfigType<typeof xxxConfig>` + `@Inject(xxxConfig.KEY)`; factories are also plain functions for CLI scripts... _(from phase 02)_
- `src/database/data-source.ts` loads `.env` via `import 'dotenv/config'` and calls `databaseConfig()` directly. _(from phase 02)_
- Database connection parameters come from `databaseConfig` as single source of truth — never duplicated across `AppModule` and `data-source.ts`... _(from phase 02)_
- `TypeOrmModule.forRootAsync` injects `databaseConfig.KEY` with `autoLoadEntities: true` and `synchronize: false`. _(from phase 02)_

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

## UI Inventory

_Frontend-runtime only — no screen inventory needed for this phase.
Run /screen-inventory next-frontend-config-base if a UI surface is added in a future revision._

## Non-UI / Deferred Capabilities

_None._

## Testing Requirements

### next-frontend

| Artifact type | Required layers |
|---------------|-----------------|
| Page — sync RSC, static (`app/**/page.tsx`) | None (skip isolated unit test) |
| Page — sync RSC composing interactive client UI | Unit on client child (`*.spec.tsx`) + Page Integration (`*.integration-spec.tsx`) and/or E2E (`tests/*.e2e-spec.ts`) |
| Page — `async` RSC (`await fetch`, `<Suspense>`, `"use cache"`) | E2E (`tests/*.e2e-spec.ts`) only — Vitest cannot render `async` RSCs |
| Layout (`app/**/layout.tsx`) | None if static shell; E2E (`tests/*.e2e-spec.ts`) when logic/auth-bearing |
| Client component (`"use client"`, callbacks/props only) | Unit (`*.spec.tsx` — RTL + `userEvent`, mock `next/navigation` if used) |
| Client component (`"use client"`, orchestrates `fetch`/BFF) | Integration (`*.integration-spec.tsx` — RTL + `userEvent` + MSW) + E2E for critical flows |
| Feature component (`components/<feature>/*.tsx`, server, stateless) | Skip unit — covered transitively via consumers / E2E |
| UI primitive (`components/ui/*.tsx`) | Skip stock `cva` wrappers; Unit (`*.spec.tsx`) only for custom behavioral/a11y branching |
| Custom SVG icon (`components/icons/*.tsx`) | None |
| Utility / config / API helper (`lib/**/*.ts`) | Unit (`*.spec.ts`) for branching/configured-lib contracts; Integration (`*.integration-spec.ts` with MSW) if calling `fetch` |
| Custom hook (`hooks/*.ts`) | Unit (`*.spec.ts(x)`) via `renderHook` (+ MSW if hook fetches) |
| BFF Route Handler (`app/api/**/route.ts`) | BFF Integration (`*.integration-spec.ts` with `msw/node`, `@vitest-environment node`) + Unit (`*.spec.ts`) for pure helpers |
| Future types (`proxy.ts`, Server Actions, `error.tsx`, `loading.tsx`, `not-found.tsx`) | Unit / Integration / E2E per artifact recipe (`artifacts/future-types.md`) |
