---
trigger: glob
globs: "nestjs-project/src/**/*.ts, nestjs-project/test/**/*.ts"
paths:
  - "nestjs-project/src/**/*.ts"
  - "nestjs-project/test/**/*.ts"
description: "TypeScript strictness, dependency injection, typed config consumption, async/await, constants, shared types, and utilities"
---

# NestJS & TypeScript Source Conventions

## TypeScript Strictness (`npx tsc --noEmit` Clean)

- `npx tsc --noEmit` must exit with code `0` at all times — never leave compilation or type errors as debt for a future task
- **Type-only imports:** when an import is used exclusively as a type (annotations, generics, `implements`), use `import type` or inline `{ type SomeType }` so TypeScript does not emit unnecessary runtime/decorator references:
  ```typescript
  import type { ConfigType } from '@nestjs/config';
  import { Injectable, type INestApplication } from '@nestjs/common';
  ```
- **Typed `ConfigType`:** always type injected `registerAs` namespaces with `ConfigType<typeof authConfig>` from `@nestjs/config` — never `ReturnType<typeof authConfig>`
- **Null narrowing & branded library types:** narrow nullable / optional values explicitly (`process.env.PORT ?? '3000'`) instead of passing `undefined`, and narrow branded library string types (such as `JwtSignOptions['expiresIn']`) at the config/adapter boundary rather than widening fields to `any`

## Dependency Injection & Config Consumption

- Inject via constructor: `constructor(private readonly service: SomeService) {}`
- Never use `new` to instantiate services or repositories
- Use `private readonly` by default; `protected` only for subclasses
- Use `@Inject()` only when needed: for typed configuration namespaces (`@Inject(authConfig.KEY)`), custom provider tokens, or NestJS symbols (`APP_GUARD`). For standard class-based providers, constructor injection without `@Inject()` is sufficient
- Never read `process.env` directly outside `src/config/` (and test harness helpers in `test/`) — always inject the typed `registerAs` namespace

## Async/Await

- Every I/O method: `async` with explicit `Promise<T>` return type
- Use `await`, never `.then()` / `.catch()`
- No un-awaited (floating) Promises

## Constants, Shared Types, and Pure Utilities

- Place repeated strings/numbers in `<module>.constants.ts` (e.g., `auth.constants.ts`, `mail.constants.ts`) using `as const` for literal types — never duplicate magic literals across files
- Place shared payload and request contracts in `<module>.types.ts` (e.g., `JwtPayload`, `RefreshTokenPayload`, `AuthenticatedRequest` in `src/auth/auth.types.ts`) so services, guards, decorators, and tests share a single source of truth
- Extract reusable pure functions shared across modules into `src/common/utils/*.util.ts` (e.g., `normalizeEmail` in `src/common/utils/email.util.ts`) rather than duplicating normalization or formatting logic
