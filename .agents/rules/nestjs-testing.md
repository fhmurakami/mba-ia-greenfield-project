---
trigger: glob
globs: "nestjs-project/**/*.spec.ts, nestjs-project/**/*.integration-spec.ts, nestjs-project/**/*.e2e-spec.ts, nestjs-project/test/**"
paths:
  - "nestjs-project/**/*.spec.ts"
  - "nestjs-project/**/*.integration-spec.ts"
  - "nestjs-project/**/*.e2e-spec.ts"
  - "nestjs-project/test/**"
description: "Implementation rules for authoring NestJS unit, integration, and HTTP E2E test suites"
---

# Testing Implementation Rules

> Suffix selection (`*.spec.ts` vs `*.integration-spec.ts` vs `*.e2e-spec.ts`), file placement, and CLI/parallelism rules are pre-creation and CLI decisions covered in `nestjs-project/AGENTS.md`. The rules below apply when authoring test files.

## Unit Suites (`*.spec.ts`)

- Build isolated test modules via `Test.createTestingModule()` and mock owned collaborator services/repositories across module boundaries (`getRepositoryToken(Entity)`, `useValue`, or `.overrideProvider()` — never module-level `jest.mock(...)` or spying on private methods)
- A `*.spec.ts` test that boots `TypeOrmModule.forRoot` or opens a real `DataSource` is **not** a unit test — convert it to `*.integration-spec.ts`
- Use **real** instances of configured libraries (`JwtModule.register(...)`) and **real** `argon2` hashing/verification rather than mocking them
- Call `jest.restoreAllMocks()` in `afterEach` whenever `jest.spyOn` is used

## Modules Using `forRootAsync` / `registerAsync` + `ConfigType`

When the module under test (or any of its imports) configures a dynamic module with `inject: [someConfig.KEY]`, include a **global** `ConfigModule` in the `TestingModule`:

```typescript
ConfigModule.forRoot({ isGlobal: true, load: [appConfig, mailConfig] })
```

`forRootAsync` factory contexts do not inherit non-global providers — omitting `isGlobal: true` triggers cryptic `"Nest can't resolve dependencies of the (?)"` errors.

## Mocking `dataSource.transaction(callback)` & Testing Compensation

- **Unit tests:** stub `DataSource.transaction` to invoke the callback with a mock `EntityManager`:
  ```typescript
  const mockManager = { findOne: jest.fn(), save: jest.fn(), update: jest.fn() };
  const mockDataSource = { transaction: jest.fn((cb) => cb(mockManager)) };
  ```
- **Integration tests (including compensation paths):** use the real `DataSource`. When testing multi-step operations with compensating cleanup on failure (e.g., deleting a saved user if channel or token creation throws), `jest.spyOn` the failing collaborator to reject once and assert against PostgreSQL that the compensating delete actually ran

## Integration Suites (`*.integration-spec.ts`)

- **Never use `localhost` / `127.0.0.1` for container services:** tests run inside `nestjs-api`, so always connect via Docker Compose service names (`db`, `mailpit`)
- **Reuse shared DB helpers (`test/create-test-data-source.ts`):**
  - Use `getTestTypeOrmOptions(...)`, `createTestDataSource(...)`, and `clearTestTables(dataSource)` (`TRUNCATE TABLE ... RESTART IDENTITY CASCADE`) — never ad-hoc `DataSource` configs, `synchronize: true`, or `repository.delete({})` (which throws on empty criteria)
  - When passing an explicit `entities: [...]` array instead of relying on `autoLoadEntities: true`, pass explicit entity classes (never glob strings) including the **full transitive closure** of related entities (e.g., `[User, Channel, RefreshToken]`)
- **Reuse shared Mailpit helpers (`test/mailpit.ts`):** use `clearMailpitMessages()`, `getMailpitMessages()`, `extractConfirmationTokenFromMailpit()`, and `extractPasswordResetTokenFromMailpit()`; set `jest.setTimeout(15000)` on suites combining real Argon2 + SMTP/PostgreSQL
- Always close connections in `afterAll` (`await moduleRef.close()` or `await dataSource.destroy()`)

## HTTP E2E Suites (`*.e2e-spec.ts`) & Global `APP_GUARD` State

- Exercise full HTTP lifecycles with `supertest` against `AppModule` and real PostgreSQL/Mailpit, applying **`configureApp(app)`** (`src/common/configure-app.ts`) in `beforeAll` and `await app.close()` in `afterAll`
- **Why `overrideProvider(SomeGuard)` misses `APP_GUARD`:** `{ provide: APP_GUARD, useClass: SomeGuard }` instantiates a separate token that `.overrideProvider(SomeGuard)` does not intercept. Instead, reset the underlying state token in `beforeEach`: for `@nestjs/throttler`, resolve `throttlerStorage = app.get<ThrottlerStorageService>(getStorageToken())` and call **`throttlerStorage.onApplicationShutdown()`** in `beforeEach` (never `.storage.clear()`, which leaves `hitExpirations` dirty)

## Test Structure & Scenario Isolation

- Follow Arrange-Act-Assert (AAA) with descriptive `describe('ClassName')` → `describe('method')` → `it('should ...')` blocks
- Keep **one specific scenario/behavior per `it()` block** — hoist multi-step preconditions (`registerAndConfirmUser`, `registerConfirmAndLogin`) into reusable suite helpers rather than writing monolithic multi-scenario `it()` blocks
