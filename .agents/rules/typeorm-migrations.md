---
trigger: glob
globs: "nestjs-project/**/*data-source.ts, nestjs-project/src/database/**, nestjs-project/**/migrations/**"
paths:
  - "nestjs-project/**/*data-source.ts"
  - "nestjs-project/src/database/**"
  - "nestjs-project/**/migrations/**"
description: "DataSource configuration, test DataSource entity arrays, synchronize residue recovery, migration immutability, and schema verification"
---

# DataSource & Migration Rules

## Immutability

- Never edit a migration that has already been committed/executed — create a new migration instead
- If a schema change needs to be undone after merge, write a new forward migration that reverses it

## Generation & Execution (Inside Container)

- `src/database/data-source.ts` is the CLI DataSource (`synchronize: false` in every environment)
- Before running `migration:generate`, ensure the `db` container has all existing migrations applied (`npm run migration:run`) so TypeORM diffs only the new entity changes:
  ```bash
  docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run migration:run
  docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run migration:generate -- src/database/migrations/<MigrationName>
  ```
- Never hand-write schema DDL when `migration:generate` can produce it; reserve `migration:create` for data migrations or PostgreSQL features not emitted by TypeORM, and review generated `up`/`down` SQL carefully

## Recovering from `synchronize` or Orphan-Table Residue

If entities in `src/` already have tables in the dev database without a corresponding migration file on disk, `migration:generate` will produce an empty or incomplete diff. Do **not** patch a partial migration on top:

1. Drop the orphan tables (`DROP TABLE ... CASCADE`) and clear stale rows in `migrations` (or recreate the ephemeral `db` container and run existing committed migrations).
2. Run `npm run migration:generate -- src/database/migrations/<MigrationName>` so TypeORM emits the complete `CREATE TABLE` / `ALTER TABLE` statements.
3. Apply and verify the generated migration cleanly.

## Test DataSource Entity Arrays (`create-test-data-source.ts`)

- **Pass explicit entity class arrays, never glob strings, in test DataSources:** glob entries (`'src/**/*.entity.ts'`) work in the CLI via `ts-node`, but are unreliable under `ts-jest`. Keep glob strings only in `src/database/data-source.ts`
- **Include the full transitive entity closure:** TypeORM validates the entire relation metadata graph on `DataSource.initialize()`. Whenever an explicit `entities: [...]` array is passed to `createTestDataSource(...)` or `getTestTypeOrmOptions(...)` (instead of omitting `entities` for `autoLoadEntities: true`), include every transitively reachable entity (e.g., `[User, Channel, RefreshToken]` because `RefreshToken → User ↔ Channel`) — omitting any related entity throws `EntityMetadataNotFoundError`

## Automated Verification & DB State Isolation

- Every new migration must be covered by and pass `src/database/migrations.integration-spec.ts` (`up` → schema/constraint/index inspection → `down` → `up`)
- Any test exercising `runMigrations()` / `undoLastMigration()` must either run against a dedicated temporary database dropped in `afterAll` (as in `src/database/migrations.integration-spec.ts`) or re-apply all migrations in `afterAll` so subsequent suites never encounter missing tables
