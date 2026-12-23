---
kind: task
name: task-openapi-docs-nestjs
sources_mtime:
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-20 19:11:15.138684629 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 10:06:41.361582897 -0300"
  docs/decisions/technical-decisions-base-setup.md: "2026-12-16 10:06:41.364350836 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 10:06:41.364928161 -0300"
  .agents/skills/testing-guide-nestjs-project/SKILL.md: "2026-12-02 02:46:37.580613941 -0300"
---

# task-openapi-docs-nestjs — Context

## Scope

OpenAPI specification and documentation architecture for the Nest.js backend: spec generation paradigm, DTO/controller metadata extraction, interactive UI viewer, environment exposure policy, and cross-layer OpenAPI contract sync with Next.js.

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries |
|-----|--------|-------|-------|--------|----------|-----------|
| openapi-docs-nestjs/TD-01 | ad-hoc | Backend | OpenAPI Specification Generation Approach | decided | A | @nestjs/swagger |
| openapi-docs-nestjs/TD-02 | ad-hoc | Backend | Schema & Operation Metadata Extraction Strategy | decided | A | — |
|     └─ Last revision: 2026-12-20 — Require explicit `@ApiProperty`/`@Api*Response` descriptions, examples, formats… | | | | | | |
| openapi-docs-nestjs/TD-03 | ad-hoc | Backend | Interactive API Documentation UI | decided | A | — |
| openapi-docs-nestjs/TD-04 | ad-hoc | Backend | Runtime Exposure Policy & Environment Gating | decided | A | — |
| openapi-docs-nestjs/TD-05 | ad-hoc | Cross-layer | OpenAPI Spec Artifact & Frontend Contract Sync | decided | A | openapi-typescript |

_Source files:_

- openapi-docs-nestjs — `docs/decisions/technical-decisions-openapi-docs-nestjs.md` (scope_type: ad-hoc, related_phases: [])

## Decisions Detail

### openapi-docs-nestjs/TD-01

**Recommendation:** Aligns directly with NestJS `11.2.10`, Express `5.2.1`, and the `class-validator` DTO architecture established in `auth-backend/TD-06`, gaining automated route/DTO schema derivation at the modest cost of extracting controller inline return types into response DTO classes rather than patching the TypeScript compiler (`@nestia/sdk`) or maintaining duplicate hand-written YAML.
**Libraries:** @nestjs/swagger

### openapi-docs-nestjs/TD-02

**Recommendation:** With five feature phases (03–07) of video, channel, comment, and search DTOs still ahead, `classValidatorShim: true` prevents triple-declaration drift between TypeScript types, `class-validator`, and OpenAPI at the one-time cost of a ~15-line `ts-jest` AST transformer shared with `nest-cli.json`.
**Libraries:** —

**Revisions:**
- 2026-12-20 — Require explicit `@ApiProperty`/`@Api*Response` descriptions, examples, formats, and per-status payload/error metadata alongside the CLI plugin. Rationale: bare CLI plugin defaults (`introspectComments: false` and generic `ErrorResponseDto` decorators) emitted a generic `openapi.json` with empty status descriptions, undocumented query/body parameters, and no concrete response or domain-error examples.

### openapi-docs-nestjs/TD-03

**Recommendation:** Delivers zero-setup browser exploration and Bearer JWT "Try it out" testing inside the Dockerized Express `5.2.1` stack with fully local, offline-capable static assets and no extra dependency beyond `@nestjs/swagger` v11, trading away Scalar's modern UI polish to avoid external CDN reliance.
**Libraries:** —

### openapi-docs-nestjs/TD-04

**Recommendation:** Preserves the typed `@nestjs/config` + Joi convention (`base-setup/TD-01..03`), keeps `production` unexposed by default for a first-party API, and enables HTTP E2E contract verification in `test` and one-variable opt-in for staging/evaluation deployments.
**Libraries:** —

### openapi-docs-nestjs/TD-05

**Recommendation:** Turns the OpenAPI schema generated in `TD-01` into an auditable cross-layer contract with zero Next.js 16 runtime cost and offline `next-frontend/` builds, outweighing the regeneration step once `auth-frontend` and Phases 03–07 begin consuming the NestJS DTOs.
**Libraries:** openapi-typescript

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

- Backend config uses `@nestjs/config` with namespaced `registerAs(name, () => ({...}))` factories — one file per domain in `src/config/`. _(from phase 02)_
- Env variables are validated at startup by a Joi schema in `src/config/env.validation.ts` (`allowUnknown: true, abortEarly: false`). _(from phase 02)_
- Config is injected via `ConfigType<typeof xxxConfig>` + `@Inject(xxxConfig.KEY)`; factories are also plain functions for CLI scripts. _(from phase 02)_
- `src/database/data-source.ts` loads `.env` via `import 'dotenv/config'` and calls `databaseConfig()` directly. _(from phase 02)_
- Database connection parameters come from `databaseConfig` as single source of truth — never duplicated across `AppModule` and `data-source.ts`. _(from phase 02)_
- `TypeOrmModule.forRootAsync` injects `databaseConfig.KEY` with `autoLoadEntities: true` and `synchronize: false`. _(from phase 02)_

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

## UI Inventory

_Frontend-runtime only — no screen inventory needed for this phase.
Run /screen-inventory openapi-docs-nestjs if a UI surface is added in a future revision._

## Non-UI / Deferred Capabilities

_None._

## Testing Requirements

### nestjs-project

| Artifact type | Required layers |
|---------------|-----------------|
| Entity (`*.entity.ts`) | Integration (`*.entity.integration-spec.ts`): constraints, defaults, `select: false` |
| Service with branching + DB | Unit: branch logic (mock repo) + Integration (`*.integration-spec.ts`): DB contract |
| Service with DB only (no branching) | Integration (`*.integration-spec.ts`): DB contract |
| Service with configured lib (JWT, cache) | Unit: real lib with test config |
| Service with side-effect dep (email, storage) | Integration (`*.integration-spec.ts`): real capture service (Mailpit) or local adapter |
| Module with configured imports | Compilation test: `*.module.spec.ts` (no DB) or `*.module.integration-spec.ts` (connects to DB) |
| Controller | E2E only — do NOT write unit tests |
| DTO | E2E: validation wiring test per endpoint (plus `forbidNonWhitelisted` / critical security rules) |
| Guard (custom `@nestjs/jwt` or service-backed) | Unit (with real `JwtModule` or mocked service) + E2E |
| Strategy (Passport, if ever introduced) | E2E via guard |
| Pipe (custom transformation/validation) | Unit |
| Interceptor (response transform, logging) | Unit and/or E2E |
| Exception Filter | Unit + E2E |
| Middleware | E2E |

### next-frontend

_No testing guide available — layer requirements deferred to implementation._
