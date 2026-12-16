---
kind: phase
name: phase-01-base-setup
sources_mtime:
  docs/project-plan.md: "2026-11-25 05:02:51.187158953 -0300"
  docs/decisions/technical-decisions-base-setup.md: "2026-12-15 11:58:01.701277648 -0300"
  docs/phases/phase-01-base-setup/library-refs.md: "2026-12-16 09:05:41.239399932 -0300"
  .agents/skills/testing-guide-nestjs-project/SKILL.md: "2026-12-02 02:46:37.580613941 -0300"
---

# phase-01-base-setup — Context

## Scope

**Phase name:** Fase 01 — Configuração Base do Projeto

**Capabilities** (literal, `docs/project-plan.md`):

- Repositório com estrutura de monorepo (frontend e backend)
- Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados
- Ambiente de desenvolvimento local com todos os serviços via Docker Compose
- Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)
- Fundação de IA para coding.

**Out of scope:** All runtime domain features and entities (auth, uploads, channels, comments) — delivered in Phase 02+.

**Deliverables:** ambiente de desenvolvimento funcional, banco de dados configurado.

**Affected subprojects:** `nestjs-project/`

**Deferred subprojects:** `next-frontend/` — explícito em `docs/project-plan.md` ("será criado depois, não agora").

**Sequencing notes:** First phase in the project roadmap; no prior phase dependencies.

**Neighbors (for boundary detection only):**

- **Phase 02:** Fase 02 — Cadastro, Login e Gerenciamento de Conta — Fluxo completo de criação de conta, confirmação por e-mail, login, logout e recuperação de senha.

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries |
|-----|--------|-------|-------|--------|----------|-----------|
| base-setup/TD-01 | phase | Backend | Configuration Module Approach | decided | A (@nestjs/config) | @nestjs/config |
| base-setup/TD-02 | phase | Backend | Environment Variable Validation Strategy | decided | A (Joi) | joi |
| base-setup/TD-03 | phase | Backend | Configuration Organization | decided | B (Namespaced with registerAs) | — |
| base-setup/TD-04 | phase | Backend | Sharing Config Between NestJS App and TypeORM CLI | decided | A (Shared registerAs factory) | — |

_Source files:_

- base-setup — `docs/decisions/technical-decisions-base-setup.md` (scope_type: phase, related_phases: [1])

## Capability Coverage

| Capability (from project-plan.md) | Covered by |
|-----------------------------------|------------|
| Repositório com estrutura de monorepo (frontend e backend) | _Pre-existing repository structure — no open technical decision required._ |
| Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados | base-setup/TD-01, base-setup/TD-03 |
| Ambiente de desenvolvimento local com todos os serviços via Docker Compose | base-setup/TD-02, base-setup/TD-03 |
| Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda) | base-setup/TD-04 |
| Fundação de IA para coding. | _Pre-existing AI coding foundation (`AGENTS.md`, `.agents/skills/`) — no open technical decision required._ |

## Decisions Detail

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

## Inherited Decisions Detail

_No inherited TD details._

## Inherited Conventions

_No inherited conventions — this is the first phase._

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
