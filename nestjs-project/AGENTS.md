# AGENTS.md

## Environment Startup Verification

**Default behavior:** starting the environment means starting **only infrastructure services** (database, mail, etc.) — **never** start the NestJS application server unless the user explicitly asks to run/serve the project (e.g., "rode o projeto", "suba o servidor", "run the app").

After starting infrastructure, always confirm the containers are up before proceeding:

```bash
docker compose -f nestjs-project/compose.yaml ps   # all services must show status "running" / "healthy"
```

Then verify infrastructure readiness and database schema state:

- **PostgreSQL:** `docker compose -f nestjs-project/compose.yaml exec -T db pg_isready -U streamtube` — expect `accepting connections`
- **Mailpit:** HTTP UI/API reachable on `http://localhost:8025/api/v1/messages` (host) or `http://mailpit:8025/api/v1/messages` (inside containers)
- **Database Migrations (`synchronize: false`):** TypeORM `synchronize` is `false` in all environments (`development`, `test`, `production`), and the `db` container does not use a persistent named volume in `compose.yaml`. Whenever a fresh `db` container is created, run migrations before starting the API or executing integration/E2E tests — otherwise queries will fail with `42P01` (`relation "..." does not exist`):
  ```bash
  docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run migration:run
  ```

Only start the NestJS dev server (`npm run start:dev`) when the user **explicitly** asks to run the application — never as part of "start the environment".

## Development Environment

This project runs inside Docker. Always use the container for development (pass `-f nestjs-project/compose.yaml` when running from the monorepo root, and `-T` for non-interactive commands):

```bash
# Start containers
docker compose -f nestjs-project/compose.yaml up -d

# Install dependencies (first time or when adding packages)
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm install

# Apply pending database migrations
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run migration:run

# Run the dev server (watch mode — only when explicitly requested)
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run start:dev
```

Services:

- `nestjs-api` — NestJS API, port `3000` (reads `.env` directly from the mounted `/home/node/app` volume)
- `db` — PostgreSQL 17, port `5432`, database `streamtube`, user/password `streamtube`
- `mailpit` — Mailpit SMTP capture server, SMTP port `1025`, Web UI & REST API port `8025`

### Container Networking

Inside a Docker container, `localhost` (`127.0.0.1`) resolves **only to that container itself** — never to `db`, `mailpit`, or any other sibling container.

- **Inside containers (`nestjs-api`, tests, seeds, migrations, configs, `.env`, `.env.example`):** always connect to infrastructure services using their **Docker Compose service name** from `compose.yaml` (`DB_HOST=db`, `MAIL_HOST=mailpit`, default `'db'` / `'mailpit'` in `registerAs` / Joi schemas — **never** `'localhost'`). The same rule applies to any future containerized service (queue/Redis, S3/MinIO).
- **On the host machine (`curl`, browser, host MCP tools, clickable email links via `APP_URL` in local dev):** use `localhost` with the published port (e.g., `curl http://localhost:3000`, `http://localhost:8025`).

All verification and teardown commands run on the **host machine**:

```bash
# Verify NestJS is running (expect 200 + "Hello World!")
curl http://localhost:3000

# Verify PostgreSQL is ready (runs inside the db container)
docker compose -f nestjs-project/compose.yaml exec -T db pg_isready -U streamtube

# Check container logs
docker compose -f nestjs-project/compose.yaml logs nestjs-api
docker compose -f nestjs-project/compose.yaml logs db
docker compose -f nestjs-project/compose.yaml logs mailpit

# Tear down the entire environment
docker compose -f nestjs-project/compose.yaml down
```

## Commands

**Strict rule:** every `npm`, `npx`, `node`, `tsc`, and Jest command runs **inside the `nestjs-api` container**, never on the host. Running on the host causes env-var divergence (`DB_HOST` / `MAIL_HOST`), uses a different Node environment, and produces results that do not match Docker/CI.

### Container-only commands (prefix with `docker compose -f nestjs-project/compose.yaml exec -T nestjs-api`)

```bash
npm run start:dev                        # Dev server with hot-reload
npm run build                            # Compile to dist/
npm run start:prod                       # Run compiled build

npm test                                 # Unit + integration tests (serial via maxWorkers: 1)
npm test -- users.service.spec           # Run matching unit/integration test file(s) (Jest 30 positional pattern)
npm run test:watch                       # Unit + integration tests in watch mode
npm run test:cov                         # Coverage report
npm run test:e2e                         # HTTP E2E tests (serial via maxWorkers: 1)
npm run test:e2e -- auth.e2e-spec        # Run matching E2E test file(s)

npm run migration:run                    # Apply pending TypeORM migrations
npm run migration:revert                 # Revert the last executed migration
npm run migration:generate -- src/database/migrations/<Name> # Generate migration from entity diff
npm run migration:create -- src/database/migrations/<Name>   # Create empty migration
npm run seed                             # Run database seed script

npx tsc --noEmit                         # Type-check (required before declaring a task done)
npm run lint                             # ESLint with auto-fix
npm run format                           # Prettier formatting
```

### Host-only commands (Docker & connectivity probes)

```bash
docker compose -f nestjs-project/compose.yaml ps
docker compose -f nestjs-project/compose.yaml logs nestjs-api
docker compose -f nestjs-project/compose.yaml exec -T db pg_isready -U streamtube
curl http://localhost:3000
```

## Test Conventions & Placement

Decide which test files to create and where to place them **before** creating files:

| Test Layer                  | File Suffix                   | Placement                       | When to Use                                                                                         |
| --------------------------- | ----------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Unit**                    | `*.spec.ts`                   | Colocated next to source (`src/`) | Pure service branching, guards, custom pipes/filters, Joi schemas, pure `*.util.ts` helpers         |
| **Module Compilation (DI)** | `*.module.spec.ts`            | Colocated next to module (`src/`) | Modules with configured imports that do **not** open a PostgreSQL connection (e.g., `MailModule`)   |
| **Module Compilation (DB)** | `*.module.integration-spec.ts`| Colocated next to module (`src/`) | Modules importing `TypeOrmModule` or DB-backed modules (connects to PostgreSQL on `.compile()`)     |
| **Integration**             | `*.integration-spec.ts`       | Colocated next to source (`src/`) | Entities, DB-backed services, Mailpit SMTP services, and `src/database/migrations.integration-spec.ts` |
| **HTTP E2E**                | `*.e2e-spec.ts`               | Inside `test/`                  | Full HTTP lifecycle (`supertest` + `AppModule`). Controllers and DTOs are tested **via E2E only**   |

- Always use the hyphenated suffix **`*.integration-spec.ts`** (never `*.integration.spec.ts` with a dot) so Jest's `testRegex` (`.*\.(integration-)?spec\.ts$`) matches it consistently.
- Never write unit tests for controllers (`*.controller.ts`) or standalone spec files for declarative DTOs (`*.dto.ts`).

### Parallelism in Tests

- **Single shared database & SMTP capture:** integration (`*.integration-spec.ts`) and E2E (`*.e2e-spec.ts`) suites connect to the same Docker `db` (`streamtube`) and `mailpit` containers, truncating tables (`clearTestTables`) and deleting captured emails (`clearMailpitMessages`) in `beforeEach`.
- **Keep `maxWorkers: 1`:** both `package.json` and `test/jest-e2e.json` set `"maxWorkers": 1` so Jest executes suites serially within a run. Never remove `maxWorkers: 1` or override it with `--maxWorkers` > 1 unless isolated per-worker databases exist.
- **Never run multiple test commands concurrently:** when running CLI verification, execute `npm test` and `npm run test:e2e` **sequentially, one at a time** — running two Jest processes in parallel against the same `db` and `mailpit` containers causes cross-process `TRUNCATE` races and flaky failures.

## Long-running Processes

Commands that never exit (dev server, watch modes) must be run in background/daemon mode — otherwise the agent blocks indefinitely waiting for the process to return.

This applies to: `start:dev`, `start:prod`, `test:watch`, and any other persistent process.

## Architecture, Layer Separation & Global Contracts

NestJS 11 with modular domain architecture. Source lives in `src/`, compiled output in `dist/`.

- **Layer Separation:**
  - **Services (`*.service.ts`)** are the exclusive home for business rules, validations, and domain decisions. They throw `DomainException` subclasses — never NestJS HTTP exceptions.
  - **Controllers (`*.controller.ts`)** are thin HTTP adapters: receive request, call service(s), return response (no `try/catch`, no business conditionals).
  - **Guards, Pipes, Interceptors, and Exception Filters** handle cross-cutting infrastructure concerns only; when a domain check is needed (e.g., channel ownership), they inject and delegate to the owning `Service`.
- **Feature Module Encapsulation:** each domain gets its own module (`UsersModule`, `ChannelsModule`, `AuthModule`, `MailModule`) registered in `AppModule`, exporting **only** its public `Service` — never its TypeORM `Repository<Entity>`.
- **Shared Bootstrap (`src/common/configure-app.ts`):** global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) and global exception filters (`DomainExceptionFilter`, `ValidationExceptionFilter`) live in `configureApp(app)`, shared by `src/main.ts` and E2E tests. Never register global pipes/filters/interceptors only in `src/main.ts`.
- **Standardized Error Format (`{ statusCode, error, message }`):** `DomainException` subclasses (`src/common/exceptions/domain.exception.ts`) define an `UPPER_SNAKE_CASE` `errorCode` and HTTP status mapped uniformly by `DomainExceptionFilter` and `ValidationExceptionFilter`.
- **Global Guards (`APP_GUARD` in `AuthModule`):**
  - `JwtAuthGuard` protects **every route across all modules by default**; mark public routes with `@Public()` and read claims with `@CurrentUser()` (`JwtPayload` from `src/auth/auth.types.ts`).
  - `ThrottlerGuard` runs globally before `JwtAuthGuard`; any new non-auth controller must explicitly apply `@SkipThrottle()` or a dedicated `@Throttle()` policy.
- **Typed Configuration:** never read `process.env` outside `src/config/`; use `registerAs` namespaces (`@Inject(xConfig.KEY)` + `ConfigType<typeof xConfig>`), validate in `src/config/env.validation.ts`, and document defaults in `.env.example`.
- **Build Assets & HTTP Scratchpad:** list non-TypeScript runtime files under `src/` (e.g., `.hbs` templates) in `compilerOptions.assets` (`watchAssets: true`) in `nest-cli.json`, and keep `nestjs-project/api.http` synced whenever HTTP routes or DTO payloads change.

## Code & Naming Conventions

| Artifact        | File Name (`kebab-case`)      | Symbol (`PascalCase` / named) |
| --------------- | ----------------------------- | ----------------------------- |
| Module          | `users.module.ts`             | `UsersModule` (plural)        |
| Service         | `users.service.ts`            | `UsersService`                |
| Controller      | `users.controller.ts`         | `UsersController`             |
| Entity          | `user.entity.ts`              | `User` (singular)             |
| DTO             | `create-user.dto.ts`          | `CreateUserDto`               |
| Guard / Filter  | `jwt-auth.guard.ts` / `*.filter.ts` | `JwtAuthGuard` / `*Filter` |
| Decorator       | `current-user.decorator.ts`   | `CurrentUser`                 |
| DomainException | `domain.exception.ts`         | `DomainException`             |
| Constants       | `auth.constants.ts`           | `as const` named exports      |
| Types / Utility | `auth.types.ts` / `email.util.ts` | PascalCase types / camelCase fns |

- **TypeScript / Linting / Formatting:** `nodenext` module resolution, `ES2023` target, `strictNullChecks` on, `noImplicitAny` off, `emitDecoratorMetadata` + `experimentalDecorators` on, Prettier single quotes + trailing commas. Source-level DI, `async/await`, constants, and shared type conventions are enforced via `.agents/rules/nestjs-common-conventions.md`.

## REST Conventions

This is a RESTful API. Use plural resource nouns (`@Controller('channels')`), nested sub-resources (`@Controller('channels/:channelId/videos')`), proper HTTP methods (`GET` for reads and direct clickable browser/email links, `POST`/`PATCH`/`DELETE` for mutations), and accurate status codes (`200`, `201`, `204`).
