> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# File Conventions

## Naming & Placement

| Layer           | File Pattern            | Location                        | Jest Config                                                                                                   |
| --------------- | ----------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Unit**        | `*.spec.ts`             | Colocated with source in `src/` | `package.json` → `jest` section (`rootDir: "src"`, `testRegex: ".*\\.(integration-)?spec\\.ts$"`, `maxWorkers: 1`) |
| **Integration** | `*.integration-spec.ts` | Colocated with source in `src/` | Same config as unit (matched by `.*\.(integration-)?spec\.ts$`, serialized via `maxWorkers: 1`)               |
| **E2E**         | `*.e2e-spec.ts`         | `test/` directory               | `test/jest-e2e.json` (`rootDir: "."`, `testRegex: ".e2e-spec.ts$"`)                                           |

> **Module compilation test naming:** Use `*.module.spec.ts` only for modules that do not connect to PostgreSQL (e.g., `mail.module.spec.ts`). Modules that import `TypeOrmModule` or DB-backed modules connect to PostgreSQL on `.compile()` and **must** be named `*.module.integration-spec.ts`.

### Examples

```
src/
  users/
    users.service.ts
    users.service.spec.ts                  # Unit test
    users.service.integration-spec.ts      # Integration test
    users.module.ts
    users.module.integration-spec.ts       # Module compilation test (connects to DB)
    entities/
      user.entity.ts
      user.entity.integration-spec.ts      # Entity integration test
  auth/
    auth.service.ts
    auth.service.spec.ts                   # Unit test
    auth.service.integration-spec.ts       # Integration test
    auth.module.ts
    auth.module.integration-spec.ts        # Module compilation test (connects to DB)
  mail/
    mail.module.ts
    mail.module.spec.ts                    # Module compilation test (no DB connection)
    mail.service.integration-spec.ts       # Mailpit SMTP integration test
test/
  auth.e2e-spec.ts                         # E2E tests for /auth
  create-test-data-source.ts               # Shared PostgreSQL test DataSource & cleanup helpers
  mailpit.ts                               # Shared Mailpit HTTP inspection & token extraction helpers
```

## Running Tests

All commands run inside the Docker container:

```bash
# Unit + integration tests (all *.spec.ts and *.integration-spec.ts in src/)
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm test

# Unit + integration tests in watch mode
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run test:watch

# E2E tests
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run test:e2e

# Coverage report
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run test:cov

# Run specific test file(s) (Jest 30 positional pattern)
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm test -- users.service.spec
docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run test:e2e -- auth.e2e-spec
```

## Coverage Targets (Thorough)

Since the team follows a **thorough** coverage philosophy:

| Metric         | Target | Notes                                       |
| -------------- | ------ | ------------------------------------------- |
| **Statements** | >= 85% | Overall project target                      |
| **Branches**   | >= 80% | Ensures conditional logic is tested         |
| **Functions**  | >= 85% | Every significant function should be tested |
| **Lines**      | >= 85% | Consistent with statement coverage          |

**Per-artifact expectations:**

- Services with branching: 90%+ branch coverage
- Entities: 100% constraint coverage (every unique, not-null, `select: false`, cascade tested)
- Controllers: 0% unit coverage (tested only via E2E)
- Modules with configured imports: 100% compilation coverage
- Guards: 100% of access control paths tested
- Exception filters: 100% of mapping rules tested

**What to exclude from coverage:**
Add to jest config `coveragePathIgnorePatterns` if needed:

- `main.ts` — bootstrap file, not testable via unit/integration
- `*.module.ts` — modules are tested by compilation tests, not by line coverage
- `*.dto.ts` — DTOs are declarative; validation is tested via E2E
- `*.constants.ts` — static values, no behavior
- `dist/` — compiled output

## Jest Configuration

**Unit + Integration** (in `package.json`):

```json
{
  "jest": {
    "moduleFileExtensions": ["js", "json", "ts"],
    "rootDir": "src",
    "testRegex": ".*\\.(integration-)?spec\\.ts$",
    "maxWorkers": 1,
    "transform": { "^.+\\.(t|j)s$": "ts-jest" },
    "collectCoverageFrom": ["**/*.(t|j)s"],
    "coverageDirectory": "../coverage",
    "testEnvironment": "node"
  }
}
```

**E2E** (in `test/jest-e2e.json`):

```json
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": ".",
  "testEnvironment": "node",
  "testRegex": ".e2e-spec.ts$",
  "transform": { "^.+\\.(t|j)s$": "ts-jest" }
}
```

## Test Structure

Follow Arrange-Act-Assert (AAA) and isolate **one specific scenario per `it()` block**:

```typescript
it('should throw InvalidCredentialsException when user is not found', async () => {
  // Arrange
  usersService.findByEmail.mockResolvedValue(null);

  // Act & Assert
  await expect(
    authService.login({ email: 'no@user.com', password: 'StrongPassword123' }),
  ).rejects.toThrow(InvalidCredentialsException);
});
```

Use descriptive `describe` / `it` blocks and hoist multi-step preconditions (such as `registerAndConfirmUser`) into reusable suite helpers:

- `describe('AuthService')` → `describe('login')` → `it('should throw when ...')`
- Name tests with `"should"` + expected observable behavior
- Group by method or scenario, not by test type
