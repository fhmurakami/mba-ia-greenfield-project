> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Gotchas & Pitfalls

Stack-specific pitfalls for NestJS 11 + Jest 30 + TypeORM 0.3 + PostgreSQL 17 + Argon2 + `@nestjs/throttler` 6 + ts-jest 29.

---

## 1. `repository.delete({})` throws on empty criteria — use `clearTestTables`

**Problem:** `repository.delete({})` throws `Empty criteria(s) are not allowed for delete.` in TypeORM.

**Fix:** Always use `clearTestTables(dataSource)` from `test/create-test-data-source.ts`, which safely quotes table names and runs `TRUNCATE TABLE ... RESTART IDENTITY CASCADE`:

```typescript
// BAD
await userRepository.delete({});

// GOOD
import { clearTestTables } from '../../test/create-test-data-source';
await clearTestTables(dataSource);
```

---

## 2. `Test.createTestingModule()` does NOT execute `main.ts` — call `configureApp(app)`

**Problem:** Global pipes (`ValidationPipe`) and global exception filters (`DomainExceptionFilter`, `ValidationExceptionFilter`) are not applied automatically by `createNestApplication()`.

**Fix:** Call the shared `configureApp(app)` helper (`src/common/configure-app.ts`) in every E2E `beforeAll`:

```typescript
import { configureApp } from '../src/common/configure-app';

beforeAll(async () => {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = moduleFixture.createNestApplication();
  configureApp(app);
  await app.init();
});
```

Never duplicate `app.useGlobalPipes(...)` or `app.useGlobalFilters(...)` inline in E2E tests.

---

## 3. Forgetting `app.close()` / `dataSource.destroy()` causes Jest to hang

**Problem:** Open database pools or HTTP handles keep the Node event loop alive after tests finish.

**Fix:** Always close the Nest application, TestingModule, or standalone DataSource in `afterAll`:

```typescript
afterAll(async () => {
  await app.close();
});

// For standalone DataSource (entity integration tests):
afterAll(async () => {
  await dataSource.destroy();
});
```

---

## 4. Jest 30 CLI flag changes (`--testPathPattern` removed)

**Problem:** Jest 30 removed `--testPathPattern` (pluralized to `--testPathPatterns`). Passing `--testPathPattern` fails immediately.

**Fix:** Pass a positional file pattern after `--`:

```bash
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm test -- users.service.spec
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run test:e2e -- auth.e2e-spec
```

---

## 5. `synchronize` is `false` everywhere — run migrations on fresh `db` containers

**Problem:** TypeORM `synchronize` is `false` across `development`, `test`, and `production`, and the `db` service in `compose.yaml` uses ephemeral container storage. If `docker compose up -d` creates a new `db` container without running migrations, integration and E2E tests fail with PostgreSQL `42P01` (`relation "..." does not exist`).

**Fix:** Run `npm run migration:run` inside `nestjs-api` after creating a fresh `db` container, and use `getTestTypeOrmOptions` / `createTestDataSource` (`synchronize: false`) in tests.

---

## 6. PostgreSQL table names in raw queries

**Problem:** Unquoted identifiers or mismatched casing can break raw SQL cleanup or inspection queries.

**Fix:** Prefer `clearTestTables(dataSource)` (`test/create-test-data-source.ts`) or quote `repository.metadata.tableName`:

```typescript
const tableName = dataSource.getRepository(User).metadata.tableName;
await dataSource.query(`SELECT COUNT(*) FROM "${tableName}"`);
```

---

## 7. E2E vs Integration vs Unit test imports & module compilation naming

**Rule of thumb:**

- **E2E (`*.e2e-spec.ts`):** `imports: [AppModule]` + `configureApp(app)` → full HTTP stack
- **Integration (`*.integration-spec.ts`):** `TypeOrmModule.forRoot(getTestTypeOrmOptions(...))` + `TypeOrmModule.forFeature([...])` + target providers
- **Module compilation (`*.module.integration-spec.ts` vs `*.module.spec.ts`):** modules that connect to PostgreSQL on `.compile()` must use `.integration-spec.ts`; pure non-DB modules use `.spec.ts`
- **Unit (`*.spec.ts`):** `providers: [ServiceUnderTest, { provide: Dep, useValue: mock }]` (+ real configured libs such as `JwtModule.register(...)`)

---

## 8. `jest.mock()` with NestJS DI — prefer `useValue` over `jest.mock()`

**Fix:** Use NestJS DI provider overrides (`{ provide: UsersService, useValue: { ... } }` or `.overrideProvider(...)`) instead of module-level `jest.mock(...)`.

---

## 9. Shared PostgreSQL database & serial execution (`maxWorkers: 1`)

**Context:** Integration test suites share the `streamtube` PostgreSQL database and truncate tables in `beforeEach`. `package.json` already sets `"maxWorkers": 1` so `npm test` runs suites serially without cross-file race conditions. Keep `maxWorkers: 1` intact.

---

## 10. Supertest response types with `moduleResolution: "nodenext"`

```typescript
import request from 'supertest';
import { App } from 'supertest/types';

let app: INestApplication<App>;
```

---

## 11. Argon2id in tests — do NOT mock, increase suite timeout when needed

**Context:** Password hashing uses `argon2` (`Argon2id`), which is intentionally memory-hard and CPU-intensive.

**Fix:** Never mock `argon2` in unit, integration, or E2E tests — exercising real `argon2.hash` / `argon2.verify` validates actual digest compatibility. On integration and E2E suites that combine Argon2 with PostgreSQL and Mailpit SMTP, set `jest.setTimeout(15000)` at the top of `describe(...)`.

---

## 12. Resetting `@nestjs/throttler` state between E2E tests

**Problem:** `ThrottlerGuard` is registered globally via `APP_GUARD`. Calling `(throttlerStorage as any).storage.clear()` between tests leaves internal expiration timers (`hitExpirations`) dirty in `@nestjs/throttler`, causing flaky `429 Too Many Requests` failures in subsequent tests.

**Fix:** Resolve `ThrottlerStorageService` via `getStorageToken()` and call `throttlerStorage.onApplicationShutdown()` in `beforeEach`:

```typescript
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';

let throttlerStorage: ThrottlerStorageService;

beforeAll(async () => {
  // ... after app.init()
  throttlerStorage = app.get<ThrottlerStorageService>(getStorageToken());
});

beforeEach(async () => {
  throttlerStorage.onApplicationShutdown();
  await clearTestTables(dataSource);
  await clearMailpitMessages();
});
```
