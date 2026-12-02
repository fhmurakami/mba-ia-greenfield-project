> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Additional & Future Artifact Types

Guidance for cross-cutting artifacts already present in `nestjs-project` (decorators, config validation, pure utilities, migrations) and upcoming infrastructure types (event listeners, queue consumers, cron jobs, health checks).

---

## Custom Decorators (`*.decorator.ts`) — Implemented

- **Parameter decorators** (e.g., `@CurrentUser()` in `src/auth/decorators/current-user.decorator.ts`): **E2E only** — verify extracted `JwtPayload` / claim values (`@CurrentUser()`, `@CurrentUser('sub')`) via protected controller routes in E2E tests
- **Metadata decorators** (e.g., `@Public()` in `src/auth/decorators/public.decorator.ts`): **Skip standalone unit tests** — verify the behavior they enable in guard/E2E tests

---

## Config Validation (`env.validation.ts`) — Implemented

- Validate the Joi `envValidationSchema` directly in a fast unit test (`src/config/env.validation.spec.ts`):
  - Accepts valid defaults and explicit overrides
  - Rejects missing required secrets (`JWT_SECRET`, `JWT_REFRESH_SECRET`), invalid ports/URLs, or malformed token expiration durations

---

## Pure Utilities (`*.util.ts`) & Migrations — Implemented

- **Pure helper modules** with branching/edge cases (`src/channels/nickname.util.spec.ts`, `src/common/utils/email.util.spec.ts`): **Unit test directly** without NestJS `TestingModule` overhead
- **TypeORM Migrations** (`src/database/migrations/*.ts`): **Integration test** via `src/database/migrations.integration-spec.ts` verifying full `up` → schema inspection → `down` → `up` against an isolated database

---

## Event Listeners / Handlers (Future)

If the project adopts `@nestjs/event-emitter`:

- **Handlers with business logic:** Unit (mock dependencies) + Integration (`*.integration-spec.ts` with real DB/external systems)
- **Handlers with only side effects:** Integration (`*.integration-spec.ts`)
- Call the handler method directly in unit/integration tests rather than testing framework event emission mechanics

---

## Queue Consumers / Processors (Future)

When queue processing is introduced for video transcoding:

- **Processor with business logic:** Unit (mock deps) + Integration (`*.integration-spec.ts` with real DB/storage/broker using Compose service names)
- Verify error handling, retry/dead-letter behavior, and persistence side effects

---

## Scheduled Tasks / Cron (Future)

If `@nestjs/schedule` is introduced (e.g., pruning expired tokens):

- Test the scheduled method directly as a regular service method (Unit and/or Integration)
- Do not test `@Cron()` timer scheduling itself

---

## Health Checks (Future)

If `@nestjs/terminus` is introduced:

- **Layer assignment:** **E2E** — verify `200` when dependencies are healthy and `503` when a dependency is unavailable
