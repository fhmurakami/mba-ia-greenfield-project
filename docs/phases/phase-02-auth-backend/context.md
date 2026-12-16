---
kind: phase
name: phase-02-auth-backend
sources_mtime:
  docs/project-plan.md: "2026-11-25 05:02:51.187158953 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-15 11:59:02.679701564 -0300"
  docs/phases/phase-01-base-setup/context.md: "2026-12-16 09:06:30.323393474 -0300"
  docs/phases/phase-02-auth-backend/library-refs.md: "2026-12-16 09:44:45.667690354 -0300"
  .agents/skills/testing-guide-nestjs-project/SKILL.md: "2026-12-02 02:46:37.580613941 -0300"
---

# phase-02-auth-backend — Context

## Scope

**Phase name:** Fase 02 — Cadastro, Login e Gerenciamento de Conta

**Capabilities** (literal, `docs/project-plan.md`):

- Serviço de envio de e-mails transacionais
- Cadastro de usuário com e-mail e senha
- Criação automática do canal do usuário a partir do prefixo do e-mail
- Confirmação de conta via e-mail com link de ativação
- Login e controle de sessão do usuário
- Logout
- Recuperação de senha: solicitação via e-mail → link com token → redefinição

**Out of scope:** UI screens (`Telas de cadastro, login, confirmação de conta e recuperação de senha`, owned by sibling slice `auth-frontend`) and all Phase 03+ capabilities (video upload, processing, playback, comments, likes, subscriptions).

**Deliverables:** fluxo completo de cadastro → confirmação → login → recuperação de senha funcionando. Canal criado automaticamente para cada usuário.

**Affected subprojects:** `nestjs-project/`

**Deferred subprojects:** `next-frontend/` — UI screens belong to sibling slice `auth-frontend`.

**Sequencing notes:** Depends on Fase 01 — Configuração Base do Projeto (`phase-01-base-setup`); `depends_on_slices: []`.

**Neighbors (for boundary detection only):**

- **Phase 01:** Fase 01 — Configuração Base do Projeto — Estrutura inicial do projeto com ambiente completo rodando localmente.
- **Phase 03:** Fase 03 — Upload e Processamento de Vídeos — Upload de arquivos grandes sem travar o sistema, processamento automático do vídeo e geração de URL única.

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries |
|-----|--------|-------|-------|--------|----------|-----------|
| auth-backend/TD-01 | phase | Backend | Password Hashing Algorithm | decided | B (Argon2id) | argon2 |
| auth-backend/TD-02 | phase | Backend | Auth Library Approach | decided | B (Custom guards with @nestjs/jwt only) | @nestjs/jwt |
| auth-backend/TD-03 | phase | Backend | Refresh Token Strategy | decided | A (Refresh Token Rotation) | — |
| auth-backend/TD-04 | phase | Backend | Email Confirmation & Password Reset Tokens | decided | B (Random Opaque Tokens in Database) | — |
| auth-backend/TD-05 | phase | Backend | Email Sending Infrastructure | decided | A (@nestjs-modules/mailer) | @nestjs-modules/mailer, handlebars |
| auth-backend/TD-06 | phase | Backend | Request Validation Library | decided | A (class-validator + class-transformer) | class-validator, class-transformer |
| auth-backend/TD-07 | phase | Cross-layer | Error Response Standardization | decided | A (Custom Domain Exception Filter) | — |
| auth-backend/TD-08 | phase | Backend | Rate Limiting Strategy | decided | A (@nestjs/throttler) | @nestjs/throttler |
| auth-backend/TD-09 | phase | Backend | Refresh Token Format | decided | A (JWT) | @nestjs/jwt |
| auth-backend/TD-10 | phase | Backend | Channel Nickname Derivation, Sanitization & Collision Suffix | decided | A (`[a-z0-9_]` sanitization, `user_<8>` fallback, and `_<3>` collision suffix with pre-check + savepoint retry) | — |
| auth-backend/TD-11 | phase | Cross-layer | Email Confirmation Endpoint HTTP Method | decided | A (`GET /auth/confirm-email?token=<token>`) | — |

_Source files:_

- auth-backend — `docs/decisions/technical-decisions-auth-backend.md` (scope_type: phase, related_phases: [2])

## Capability Coverage

| Capability (from project-plan.md) | Covered by |
|-----------------------------------|------------|
| Serviço de envio de e-mails transacionais | auth-backend/TD-05 |
| Cadastro de usuário com e-mail e senha | auth-backend/TD-01, auth-backend/TD-06, auth-backend/TD-07, auth-backend/TD-08 |
| Criação automática do canal do usuário a partir do prefixo do e-mail | auth-backend/TD-10 |
| Confirmação de conta via e-mail com link de ativação | auth-backend/TD-04, auth-backend/TD-06, auth-backend/TD-07, auth-backend/TD-08, auth-backend/TD-11 |
| Login e controle de sessão do usuário | auth-backend/TD-01, auth-backend/TD-02, auth-backend/TD-03, auth-backend/TD-06, auth-backend/TD-07, auth-backend/TD-08, auth-backend/TD-09 |
| Logout | auth-backend/TD-02, auth-backend/TD-03, auth-backend/TD-06, auth-backend/TD-07 |
| Recuperação de senha: solicitação via e-mail → link com token → redefinição | auth-backend/TD-01, auth-backend/TD-04, auth-backend/TD-06, auth-backend/TD-07, auth-backend/TD-08 |

## Decisions Detail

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

## Inherited Decisions Detail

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

- Backend config uses `@nestjs/config` with namespaced `registerAs(name, () => ({...}))` factories — one file per domain in `src/config/`. _(from phase 01)_
- Env variables are validated at startup by a Joi schema in `src/config/env.validation.ts` (`allowUnknown: true, abortEarly: false`). _(from phase 01)_
- Config is injected via `ConfigType<typeof xxxConfig>` + `@Inject(xxxConfig.KEY)`; factories are also plain functions for CLI scripts. _(from phase 01)_
- `src/database/data-source.ts` loads `.env` via `import 'dotenv/config'` and calls `databaseConfig()` directly. _(from phase 01)_
- Database connection parameters come from `databaseConfig` as single source of truth — never duplicated across `AppModule` and `data-source.ts`. _(from phase 01)_
- `TypeOrmModule.forRootAsync` injects `databaseConfig.KEY` with `autoLoadEntities: true` and `synchronize: false`. _(from phase 01)_

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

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

_Deferred subproject — testing requirements will be defined when the testing-guide skill is created._
