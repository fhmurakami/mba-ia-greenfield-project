> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Strategies (`*.strategy.ts`)

> **Project architecture note:** This project uses **custom NestJS guards directly with `@nestjs/jwt`** (`JwtAuthGuard` in `src/auth/guards/jwt-auth.guard.ts`) rather than `@nestjs/passport` strategies. Do **not** install `@nestjs/passport` or create `*.strategy.ts` files for JWT or email/password authentication. See `artifacts/guards.md` for testing `JwtAuthGuard`.

## If Passport is ever introduced in the future (e.g., third-party OAuth)

| Scenario                        | Layer               | Why                                                                                |
| ------------------------------- | ------------------- | ---------------------------------------------------------------------------------- |
| Passport strategy (OAuth, etc.) | **E2E** (via guard) | Strategies are invoked by Passport during the HTTP lifecycle; test the full chain |

- Do not write isolated unit tests for Passport `validate()` callbacks
- Verify the full HTTP authentication handshake via E2E tests
