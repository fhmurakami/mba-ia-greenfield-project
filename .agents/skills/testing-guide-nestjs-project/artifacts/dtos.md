> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# DTOs (`*.dto.ts`)

## What to test

DTOs define HTTP input contracts validated by the global `ValidationPipe` configured in `src/common/configure-app.ts` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`). The goal is to verify **HTTP validation wiring and critical security bounds**, not to re-test `class-validator` internals:

- **Validation wiring** — invalid payloads on `@Body()`, `@Query()`, or `@Param()` return `400` with `{ statusCode: 400, error: 'VALIDATION_ERROR', message: [...] }`
- **Non-whitelisted property rejection** — because `forbidNonWhitelisted: true` is enabled alongside `whitelist: true`, unknown properties are **rejected with `400 VALIDATION_ERROR`** (not silently stripped with `200`/`201`)
- **Security-critical bounds** — password minimum/maximum length, email format, required tokens
- **Transform behavior** — `class-transformer` decorators (`@Type()`, `@Transform()`) coerce query/param values as expected

## Layer assignment

| Scenario                                     | Layer                             | Why                                                               |
| -------------------------------------------- | --------------------------------- | ----------------------------------------------------------------- |
| Standard DTO with class-validator decorators | **E2E** (within controller suite) | Proves `configureApp(app)` validation pipe is active on the route |
| DTO with security-critical validation        | **E2E** (test critical bounds)    | Security rules must be verified at the HTTP boundary              |
| DTO with complex custom `@Transform()` logic | **Unit** (rare)                   | Only if custom transform logic has non-trivial branching          |

DTOs do **not** get standalone `*.dto.spec.ts` files — validate them inside the controller's E2E test suite.

## Setup pattern

```typescript
// Inside a controller E2E suite (with configureApp(app) applied in beforeAll)
describe('POST /auth/register — DTO validation', () => {
  it('should reject invalid email format with 400 VALIDATION_ERROR', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'not-an-email', password: 'StrongPassword123' })
      .expect(400);

    expect(res.body).toEqual(
      expect.objectContaining({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
      }),
    );
  });

  it('should reject unknown properties with 400 VALIDATION_ERROR', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'new@test.com',
        password: 'StrongPassword123',
        isAdmin: true,
      })
      .expect(400);
  });
});
```

## When to skip

- Never create standalone `*.dto.spec.ts` files for declarative `class-validator` DTOs
- Do not write exhaustive permutations for every decorator on non-security fields — one wiring test per endpoint plus critical bounds suffices

## Examples from project

- **Implemented (`src/auth/dto/`):** `RegisterDto`, `LoginDto`, `ConfirmEmailDto` (`@Query()`), `ResendConfirmationDto`, `RefreshTokenDto`, `ForgotPasswordDto`, `ResetPasswordDto` — all tested via `test/auth.e2e-spec.ts`
