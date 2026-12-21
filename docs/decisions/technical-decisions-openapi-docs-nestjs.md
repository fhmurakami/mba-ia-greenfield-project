---
scope_type: ad-hoc
related_phases: []
status: decided
date: 2026-12-16
scope_description: "OpenAPI specification and documentation architecture for the Nest.js backend: spec generation paradigm, DTO/controller metadata extraction, interactive UI viewer, environment exposure policy, and cross-layer OpenAPI contract sync with Next.js."
---

# Technical Decisions — OpenAPI Documentation & Contract Strategy (Nest.js)

_Subprojects in scope:_

- `nestjs-project/` — NestJS 11 (`@nestjs/core@11.2.10`, Express `5.2.1`) backend that owns the HTTP controllers, `class-validator` DTOs, OpenAPI specification generation, interactive documentation endpoint, and environment gating.
- `next-frontend/` — Next.js 16 (`next@16.5.0`) frontend affected by the cross-layer OpenAPI contract sync strategy (`TD-05`); no frontend-only UI rendering decision is required because interactive API documentation is served by the backend rather than embedded in the product UI.

---

## TD-01: OpenAPI Specification Generation Approach

**Scope:** Backend

**Trigger:** Need to introduce accurate, maintainable OpenAPI 3.x documentation for existing (`AuthController`, `AppController`) and upcoming NestJS 11 REST endpoints.

**Context:** `nestjs-project/` runs NestJS `11.2.10` on Express `5.2.1` and already standardized on `class-validator@0.14.4` + `class-transformer@0.5.1` DTO classes with a global `ValidationPipe` (`auth-backend/TD-06`), custom global `JwtAuthGuard` + `@Public()` (`auth-backend/TD-02`), and `{ statusCode, error, message }` error payloads (`auth-backend/TD-07`). Choosing how the OpenAPI specification is produced determines whether routes and DTOs act as the source of truth or require a separate schema/compiler toolchain.

**Options:**

### Option A: Code-first with `@nestjs/swagger` (v11)

- Uses the official `@nestjs/swagger` v11 module (`DocumentBuilder` + `SwaggerModule.createDocument()`) to inspect NestJS controller decorators, HTTP status codes, and `class-validator` DTO classes and emit an OpenAPI 3.0 specification directly from code.
- **Pros:** Official NestJS 11 / Express 5 companion maintained by the core team. Reuses the existing `class-validator` DTO classes decided in `auth-backend/TD-06` without introducing a second validation paradigm. Supports global Bearer JWT security schemes (`addBearerAuth()`), custom error schemas, and Nest CLI AST introspection.
- **Cons:** Relies on `reflect-metadata` and class-based response DTOs — inline anonymous return types currently used in `AuthController` (e.g., `Promise<{ access_token: string; refresh_token: string }>`) must be extracted into named DTO classes for full response schema fidelity.

### Option B: Compiler-driven code-first with `@nestia/sdk` (`Typia`)

- Uses TypeScript compiler AST transforms (`ts-patch` + `typia` + `@nestia/sdk`) to generate OpenAPI 3.0/3.1 documents directly from pure TypeScript interfaces and controller return types at compile time, optionally feeding `SwaggerModule` via `NestiaSwaggerComposer`.
- **Pros:** Infers deep TypeScript types and inline return shapes without requiring response DTO classes or `@ApiProperty()` decorators. Built-in SDK generator and high-throughput compile-time validation if `@TypedBody()` / `@TypedRoute()` are adopted.
- **Cons:** Introduces a parallel validation/decorator ecosystem (`typia` + `ts-patch`) that conflicts with the already-decided `class-validator` + global `ValidationPipe` architecture (`auth-backend/TD-06`). Patches the TypeScript compiler across `nest build`, `ts-node`, and `ts-jest`, increasing upgrade friction on TypeScript `5.9.3` and NestJS 11.

### Option C: Design-first static specification (`openapi.yaml`)

- Authors and maintains a standalone OpenAPI 3.1 YAML/JSON file by hand as the canonical contract, serving it directly and verifying NestJS endpoints against it via E2E contract assertions or middleware.
- **Pros:** Full access to every OpenAPI 3.1 feature without framework decorator limitations. Zero runtime reflection or NestJS compiler plugin coupling. Language-agnostic review workflow before code is written.
- **Cons:** Duplicates every route, status code, and `class-validator` constraint already declared in `nestjs-project/src/`, creating ongoing manual synchronization burden across Phases 03–07 and risking silent spec-to-implementation drift unless an additional contract-validator layer is maintained.

**Recommendation:** Option A (Code-first with `@nestjs/swagger` v11) — Aligns directly with NestJS `11.2.10`, Express `5.2.1`, and the `class-validator` DTO architecture established in `auth-backend/TD-06`, gaining automated route/DTO schema derivation at the modest cost of extracting controller inline return types into response DTO classes rather than patching the TypeScript compiler (`@nestia/sdk`) or maintaining duplicate hand-written YAML.

**Decision:** Option A
**Libraries:** @nestjs/swagger

---

## TD-02: Schema & Operation Metadata Extraction Strategy

**Scope:** Backend

**Trigger:** Need to populate OpenAPI request/response property types, validation constraints, and HTTP status metadata across DTOs and controllers without causing divergence between `nest build` and `ts-jest` test runs.

**Context:** Depends on TD-01 (Option A). `@nestjs/swagger` supports two ways to attach OpenAPI metadata to DTOs and controllers: compile-time AST introspection via `@nestjs/swagger` CLI plugin or explicit runtime decorators. Notably, `nestjs-project/` compiles production builds with `@nestjs/cli@12.0.13` (`nest-cli.json`), has `"removeComments": true` in `tsconfig.json`, and runs both unit/integration (`package.json`) and HTTP E2E tests (`test/jest-e2e.json`) through `ts-jest@29.4.15` rather than `nest build`.

**Options:**

### Option A: `@nestjs/swagger` CLI Plugin (`nest-cli.json` + `ts-jest` `astTransformers`) with explicit overrides

- Registers `"@nestjs/swagger"` in `nest-cli.json` (`classValidatorShim: true`) and wires `@nestjs/swagger/plugin` into `ts-jest`'s `astTransformers.before` configuration so Jest E2E suites and `nest build` emit identical OpenAPI metadata. Request and response shapes are defined as `*.dto.ts` classes whose types, optionality (`?`), defaults, and `class-validator` rules (`@MinLength`, `@MaxLength`, `@IsEmail`) are inferred automatically; explicit `@Api*` decorators are reserved for standardized domain error responses (`{ statusCode, error, message }`), non-standard headers/queries, and auth overrides.
- **Pros:** Eliminates repetitive `@ApiProperty()` boilerplate on every DTO field across Phases 02–07 and prevents drift between `class-validator` constraints and OpenAPI schemas via `classValidatorShim: true`. Sharing the documented `ts-jest` AST transformer keeps E2E spec tests consistent with compiled builds.
- **Cons:** Couples build and test toolchains (`nest-cli.json` + Jest `transform` configs must keep plugin options aligned, and Jest cache requires bumping transformer `version` when options change). Enabling JSDoc comment introspection (`introspectComments: true`) additionally requires setting `"removeComments": false` in `tsconfig.json`.

### Option B: Explicit `@ApiProperty` & `@ApiResponse` Decorators Only (no CLI plugin)

- Leaves `nest-cli.json`, `tsconfig.json`, and `ts-jest` configurations untouched. Every property on request and response `*.dto.ts` classes is explicitly annotated with `@ApiProperty()` / `@ApiPropertyOptional()` (including explicit format/length constraints), and every controller handler declares `@ApiOperation()` and `@ApiResponse()` decorators.
- **Pros:** Zero AST transformer coupling — behaves identically under `nest start`, `nest build`, `ts-node`, and `ts-jest` with no Jest transformer cache caveats. Every OpenAPI field attribute is visible directly in source code without hidden compile-time magic.
- **Cons:** High decorator verbosity on every DTO property (TypeScript type + `class-validator` decorator + `@ApiProperty`), creating risk that developers update validation rules (e.g., `@MinLength(8)`) or optionality without updating the matching `@ApiProperty()` metadata.

**Recommendation:** Option A (`@nestjs/swagger` CLI Plugin + `ts-jest` AST transformer) — With five feature phases (03–07) of video, channel, comment, and search DTOs still ahead, `classValidatorShim: true` prevents triple-declaration drift between TypeScript types, `class-validator`, and OpenAPI at the one-time cost of a ~15-line `ts-jest` AST transformer shared with `nest-cli.json`.

**Decision:** Option A
**Libraries:** —

**Revisions:**
- 2026-12-20 — Require explicit `@ApiProperty`/`@Api*Response` descriptions, examples, formats, and per-status payload/error metadata alongside the CLI plugin. Rationale: bare CLI plugin defaults (`introspectComments: false` and generic `ErrorResponseDto` decorators) emitted a generic `openapi.json` with empty status descriptions, undocumented query/body parameters, and no concrete response or domain-error examples.

---

## TD-03: Interactive API Documentation UI

**Scope:** Backend

**Trigger:** Need to decide how developers and reviewers browse and interactively exercise the NestJS OpenAPI specification alongside the existing `nestjs-project/api.http` scratchpad.

**Context:** Depends on TD-01. Once `SwaggerModule.createDocument()` produces the `OpenAPIObject`, `nestjs-project/` (running inside Docker on Express `5.2.1` with global `JwtAuthGuard` and `ThrottlerGuard`) can serve a bundled interactive web UI, mount an alternative modern UI middleware, or expose only the machine-readable JSON document.

**Options:**

### Option A: Built-in Swagger UI (`SwaggerModule.setup`)

- Serves the official Swagger UI bundled with `@nestjs/swagger` (via `swagger-ui-express`) at a dedicated route (e.g., `/docs`) together with the raw JSON specification (e.g., `/docs-json`), enabling `persistAuthorization: true` for testing Bearer JWT endpoints (`auth-backend/TD-02`).
- **Pros:** Zero extra dependencies beyond `@nestjs/swagger` v11. Serves all static UI assets locally from `node_modules` with no external CDN requests — works completely offline inside containerized/sandboxed environments and under strict Content-Security-Policy headers. Native NestJS 11 / Express 5 support (`ui` and `jsonDocumentUrl` options built in).
- **Cons:** Older visual design and denser layout compared to modern OpenAPI viewers; lacks built-in multi-language client snippet generation (`fetch`, Node, etc.) beyond basic `curl`.

### Option B: Scalar API Reference (`@scalar/nestjs-api-reference`)

- Builds the OpenAPI document via `SwaggerModule.createDocument(app, config)`, exposes the raw JSON endpoint (`ui: false, raw: ['json']`), and mounts `apiReference({ content: document })` from `@scalar/nestjs-api-reference` on Express (`app.use('/docs', ...)`).
- **Pros:** Modern three-column reference UI with dark mode, fast search, integrated API client playground, and copy-pasteable request snippets (`fetch`, `curl`, TypeScript). Express middleware mounts cleanly before NestJS global guards (`JwtAuthGuard`, `ThrottlerGuard`).
- **Cons:** Adds an external third-party dependency (`@scalar/nestjs-api-reference`) outside the `@nestjs/*` core release cycle. By default, its HTML shell loads the UI JavaScript bundle from `https://cdn.jsdelivr.net/npm/@scalar/api-reference`, failing in offline environments or requiring CSP exceptions unless self-hosted assets are configured.

### Option C: Headless OpenAPI JSON endpoint only (no bundled web UI)

- Calls `SwaggerModule.setup('docs', app, document, { ui: false, raw: ['json'] })` to serve only the raw JSON specification (e.g., `/docs-json`), relying on `nestjs-project/api.http` and external desktop tools (Postman, Bruno, Insomnia) for interactive calls.
- **Pros:** Smallest runtime memory/asset footprint and zero HTML/JS UI attack surface on `nestjs-api`. Eliminates UI library maintenance and Express static-asset middleware overhead.
- **Cons:** Removes zero-setup browser exploration (`http://localhost:3000/docs`) for developers, reviewers, and academic evaluators inspecting the containerized project.

**Recommendation:** Option A (Built-in Swagger UI via `SwaggerModule.setup`) — Delivers zero-setup browser exploration and Bearer JWT "Try it out" testing inside the Dockerized Express `5.2.1` stack with fully local, offline-capable static assets and no extra dependency beyond `@nestjs/swagger` v11, trading away Scalar's modern UI polish to avoid external CDN reliance.

**Decision:** Option A
**Libraries:** —

---

## TD-04: Runtime Exposure Policy & Environment Gating

**Scope:** Backend

**Trigger:** Need a consistent policy across configuration, bootstrap, and HTTP E2E tests governing when OpenAPI UI and raw JSON endpoints are mounted at runtime.

**Context:** Depends on TD-01 and TD-03. `nestjs-project/` centralizes all configuration under `@nestjs/config` `registerAs` namespaces (`base-setup/TD-01`, `TD-03`), validates environment variables at startup with Joi (`base-setup/TD-02`, `src/config/env.validation.ts`), and shares application setup between `src/main.ts` and Supertest E2E suites (`test/*.e2e-spec.ts`). A cross-component policy is required so production security, local Docker development, and E2E verification behave predictably.

**Options:**

### Option A: Non-production default with typed env override (`OPENAPI_ENABLED`)

- Adds an optional boolean env variable `OPENAPI_ENABLED` validated in `src/config/env.validation.ts` and exposed through typed config (`registerAs`), defaulting to `true` when `NODE_ENV !== 'production'` (`development` and `test`) and `false` when `NODE_ENV === 'production'`. OpenAPI setup runs through a shared bootstrap helper so both `start:dev` and HTTP E2E suites verify the active routes while production stays dark unless explicitly opted in.
- **Pros:** Secure by default in `production` (hides internal endpoint inventory and interactive playground) while remaining enabled out of the box in `development` and `test` so Supertest E2E tests can assert OpenAPI contract validity without custom env overrides. Allows temporary staging/demo opt-in (`OPENAPI_ENABLED=true`) without code changes.
- **Cons:** Adds one environment variable across `env.validation.ts`, `registerAs` config, and `.env.example`, plus conditional branching in bootstrap/E2E tests to cover both enabled and disabled states.

### Option B: Always enabled in all environments (including `production`)

- Mounts the OpenAPI UI and JSON endpoints unconditionally during bootstrap with no new environment variable or `NODE_ENV` check.
- **Pros:** Simplest configuration — zero new env keys in Joi/config/`.env.example` and identical route table across `development`, `test`, and `production`. Useful if StreamTube's REST API is intended as a public developer API.
- **Cons:** Exposes the full API surface, DTO validation constraints, and interactive Swagger/Scalar playground publicly in `production` for an API whose only planned consumer (`docs/project-plan.md`) is the first-party Next.js frontend.

### Option C: Hardcoded `NODE_ENV === 'development'` check only (no env variable)

- Mounts OpenAPI solely in `src/main.ts` behind `nodeEnv === 'development'`, leaving `test` and `production` without OpenAPI routes and adding no new env variable.
- **Pros:** Zero `.env.example` / Joi schema additions, keeps production closed, and avoids initializing `SwaggerModule.createDocument()` overhead during unrelated E2E test suites.
- **Cons:** Cannot be toggled on in staging/preview containers (`NODE_ENV=production`) for debugging or evaluation without changing code, and requires E2E tests that validate the OpenAPI HTTP endpoint to override `app.nodeEnv` explicitly during test module setup.

**Recommendation:** Option A (Non-production default with typed `OPENAPI_ENABLED` override) — Preserves the typed `@nestjs/config` + Joi convention (`base-setup/TD-01..03`), keeps `production` unexposed by default for a first-party API, and enables HTTP E2E contract verification in `test` and one-variable opt-in for staging/evaluation deployments.

**Decision:** Option A
**Libraries:** —

---

## TD-05: OpenAPI Spec Artifact & Frontend Contract Sync

**Scope:** Cross-layer

**Trigger:** Need to decide whether the NestJS OpenAPI specification is also exported as a static contract artifact for `next-frontend/` TypeScript type generation or used strictly as runtime backend documentation.

**Context:** Depends on TD-01. The monorepo pairs `nestjs-project/` (NestJS 11) with `next-frontend/` (Next.js `16.5.0`, TypeScript `5.9.3`), and upcoming slices (`auth-frontend` and Phases 03–07) will consume backend endpoints and `{ statusCode, error, message }` error contracts (`auth-backend/TD-07`). Deciding how the OpenAPI schema crosses the backend↔frontend boundary establishes the single contract sync strategy across both subprojects.

**Options:**

### Option A: Committed `nestjs-project/openapi.json` artifact + `openapi-typescript` codegen in `next-frontend/`

- `nestjs-project/` exposes a generation script (executed inside `nestjs-api`) that serializes `SwaggerModule.createDocument()` to `nestjs-project/openapi.json` (owned by the producing backend subproject). `next-frontend/` uses `openapi-typescript` (devDependency, zero runtime bundle footprint) to generate static TypeScript `paths` and `components['schemas']` definitions (e.g., `lib/api/schema.d.ts`) from `../nestjs-project/openapi.json`.
- **Pros:** Compile-time FE↔BE contract sync across DTOs, responses, and domain errors — breaking backend changes surface immediately in git diffs on `openapi.json` and fail `npm run typecheck` in `next-frontend/`. `next-frontend/` builds and typechecks completely offline without requiring Docker (`db`, `mailpit`, `nestjs-api`) to be running. Zero runtime JS overhead in Next.js 16.
- **Cons:** Introduces a two-step regeneration discipline whenever backend endpoints/DTOs change (`openapi.json` export in `nestjs-project/` followed by type generation in `next-frontend/`). Because `AppModule` imports `TypeOrmModule.forRootAsync()`, the backend export script must either run inside Docker with `db` healthy or instantiate a lightweight/preview Nest context that skips live DB connections.

### Option B: Runtime-only OpenAPI in `nestjs-project/` — manual TypeScript types in `next-frontend/`

- OpenAPI is served only over HTTP by `nestjs-api` at runtime for human inspection and interactive testing; no `openapi.json` file is committed to git, and `next-frontend/` defines handwritten TypeScript request/response interfaces per feature.
- **Pros:** Zero cross-subproject file coupling, no generated artifacts tracked in git, no `openapi-typescript` dependency in `next-frontend/`, and no headless NestJS export script to maintain in `nestjs-project/`.
- **Cons:** Manual transcription allows silent contract drift (field names, nullability, HTTP status payloads) between `nestjs-project/` DTOs and `next-frontend/` fetch calls, deferring detection from `tsc --noEmit` to full-stack manual or E2E testing.

### Option C: Uncommitted OpenAPI spec — `next-frontend/` runs `openapi-typescript` against live `http://localhost:3000`

- `nestjs-project/` does not commit `openapi.json`; instead, `next-frontend/` commits generated `schema.d.ts` produced by pointing `openapi-typescript` at a running local `nestjs-api` container (`http://localhost:3000/docs-json`).
- **Pros:** Gives `next-frontend/` automated `openapi-typescript` definitions without storing an intermediate `openapi.json` file in `nestjs-project/` or building a standalone NestJS spec-export script.
- **Cons:** Couples frontend type regeneration to having the full backend Docker stack (`db` with migrations applied, `mailpit`, and `nestjs-api` dev server) running — conflicting with `nestjs-project/AGENTS.md`'s rule against running the NestJS dev server by default — and prevents backend-only PRs/CI from auditing OpenAPI contract diffs directly.

**Recommendation:** Option A (Committed `nestjs-project/openapi.json` + `openapi-typescript` type generation in `next-frontend/`) — Turns the OpenAPI schema generated in `TD-01` into an auditable cross-layer contract with zero Next.js 16 runtime cost and offline `next-frontend/` builds, outweighing the regeneration step once `auth-frontend` and Phases 03–07 begin consuming the NestJS DTOs.

**Decision:** Option A
**Libraries:** openapi-typescript

---

## Decisions Summary

| ID    | Scope       | Decision                                       | Recommendation                                                        | Choice      |
| ----- | ----------- | ---------------------------------------------- | --------------------------------------------------------------------- | ----------- |
| TD-01 | Backend     | OpenAPI Specification Generation Approach      | Option A (`@nestjs/swagger` v11 code-first)                           | Option A |
| TD-02 | Backend     | Schema & Operation Metadata Extraction Strategy | Option A (`@nestjs/swagger` CLI Plugin + `ts-jest` AST transformer)  | Option A |
| TD-03 | Backend     | Interactive API Documentation UI               | Option A (Built-in Swagger UI via `SwaggerModule.setup`)              | Option A |
| TD-04 | Backend     | Runtime Exposure Policy & Environment Gating   | Option A (Non-production default with typed `OPENAPI_ENABLED` flag)   | Option A |
| TD-05 | Cross-layer | OpenAPI Spec Artifact & Frontend Contract Sync | Option A (Committed `nestjs-project/openapi.json` + `openapi-typescript`) | Option A |
