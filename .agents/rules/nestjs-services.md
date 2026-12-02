---
trigger: glob
globs: "nestjs-project/**/*.service.ts, nestjs-project/**/*.repository.ts"
paths:
  - "nestjs-project/**/*.service.ts"
  - "nestjs-project/**/*.repository.ts"
description: "Service & repository rules — domain exceptions, TypeORM query footguns, module encapsulation, lean transactions, concurrency, and input normalization"
---

# Service & Repository Rules

## Domain Error Handling — Never Swallow Errors

Services must never catch an error and silently return `null`, `undefined`, `false`, or an empty fallback. Every error in the request lifecycle must either propagate naturally or be translated into a `DomainException` subclass (`src/common/exceptions/domain.exception.ts`) and thrown:

- Throw `DomainException` subclasses (`UPPER_SNAKE_CASE` `errorCode` + HTTP status) — **never** throw NestJS HTTP exceptions (`NotFoundException`, `ConflictException`, etc.) from services
- Narrow TypeORM driver errors safely using `error instanceof QueryFailedError` rather than untyped `error.code` access
- Only background workers, event listeners, or cron jobs may catch-and-log without rethrowing (where an uncaught exception would crash the worker)

```typescript
if (error instanceof QueryFailedError) {
  const driverError = error.driverError as { code?: string; detail?: string } | undefined;
  if (driverError?.code === '23505' && driverError.detail?.includes('(email)=')) {
    throw new EmailAlreadyExistsException();
  }
}
throw error;
```

## Module Encapsulation

- Never inject another module's `Repository<Entity>` directly — always inject and call the owning module's `Service` (`UsersService`, `ChannelsService`)
- Across independent domain modules, prefer module-owned transactions with explicit compensating actions on failure (e.g., deleting a newly created parent record if child module creation fails) over leaking `EntityManager` across decoupled modules

## TypeORM Query Pitfalls (Silent Footguns)

- **`null` in `where` is silently dropped:** `where: { used_at: null }` does **not** emit `WHERE used_at IS NULL` — TypeORM strips `null` criteria without raising an error, matching arbitrary rows! Always use `IsNull()` (and `Not(IsNull())`):
  ```typescript
  import { IsNull } from 'typeorm';

  await manager.update(VerificationToken, { id: tokenId, used_at: IsNull() }, { used_at: now });
  ```
- **`findOne` / `findOneBy` over `findOneOrFail`:** `findOneOrFail` throws TypeORM's `EntityNotFoundError` (which bypasses `DomainExceptionFilter` and surfaces as a `500`). Prefer `findOne` / `findOneBy` and throw an explicit `DomainException` when absence is a domain error
- **Explicit relation & `select: false` loading:** load relations explicitly per query (`relations: [...]` or `QueryBuilder.leftJoinAndSelect`) to avoid N+1 queries and unnecessary joins. When a flow legitimately needs a `{ select: false }` column (such as `password` during login), opt in via `select: [...]` or `.addSelect('user.password')` — never remove `select: false` from the entity

## Lean Transactions & External Side Effects

- **CPU-expensive operations outside transactions:** run password hashing/verification (`argon2.hash`, `argon2.verify`) **before** opening `dataSource.transaction(...)` so database locks are held as briefly as possible
- **External I/O after commit:** dispatch emails (`MailService`), storage uploads, and queue jobs **after** `dataSource.transaction(...)` commits — never inside an open DB transaction
- **Audit/revocation writes before throwing:** if a security action (such as revoking a compromised token family) must persist even though the method throws a `DomainException`, commit that write **outside** any transaction that will roll back on throw

## Concurrency, Atomic Updates, and Savepoints

- Inspect `result.affected` on conditional `IsNull()` updates for atomic single-use transitions (`used_at`, `revoked_at`) to prevent TOCTOU race conditions
- **PostgreSQL aborts the outer transaction on any SQL error:** when retrying after a unique violation (`23505`) inside an open transaction, a naive retry loop fails with `current transaction is aborted, commands ignored until end of transaction block` (`25P02`). Combine a proactive `existsBy(...)` pre-check with a **nested `txManager.transaction(...)` savepoint** around each insert attempt so only the colliding attempt rolls back

## Input Normalization & Anti-Enumeration

- Normalize emails via `normalizeEmail()` (`src/common/utils/email.util.ts`) before duplicate checks, lookups, persistence, or sending emails
- Preserve anti-enumeration invariants on public flows: verify password hashes before checking account state (`is_confirmed`) during login, and return silently without leaking existence on public recovery/resend flows
