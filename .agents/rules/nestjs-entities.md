---
trigger: glob
globs: "nestjs-project/**/*.entity.ts"
paths:
  - "nestjs-project/**/*.entity.ts"
description: "TypeORM entity authoring — table/column naming, timestamps, indexes, relationship decorators, and post-edit migration step"
---

# Entity Rules

## Naming and Structure

- Always pass an explicit plural `snake_case` table name to `@Entity('table_name')` — never rely on auto-generated table names
- Use UUID primary keys: `@PrimaryGeneratedColumn('uuid')`
- Name entity column properties in `snake_case` matching the database column (`is_confirmed`, `user_id`, `token_hash`, `expires_at`, `created_at`)
- Always include `@CreateDateColumn({ type: 'timestamp' }) created_at: Date`; include `@UpdateDateColumn({ type: 'timestamp' }) updated_at: Date` on mutable entities, and omit `@UpdateDateColumn()` on immutable/append-only records (such as verification or refresh tokens)

## Column & Index Conventions

- Always specify an explicit column `type` (`@Column({ type: 'varchar' })`, `@Column({ type: 'uuid' })`, `@Column({ type: 'timestamp', nullable: true })`) so metadata is never ambiguous
- Sensitive fields (`password`, secret hashes) must use `{ select: false }` when they must be excluded from default queries
- Use `{ unique: true }` for naturally unique fields (`email`, `nickname`) and add explicit `@Index([...])` decorators for lookup and foreign-key filter patterns

## Relationship Decorators

- Define bidirectional relationships (`@OneToMany` + `@ManyToOne` or `@OneToOne`) only when inverse navigation is genuinely part of the domain model and does not create cross-module circular dependencies; otherwise prefer a unidirectional `@ManyToOne(() => Parent, { onDelete: 'CASCADE' })` paired with an explicit foreign-key column (`@Column({ type: 'uuid' }) user_id: string` + `@JoinColumn({ name: 'user_id' })`)
- Avoid `{ eager: true }` except on low-cardinality relations needed on every load; prefer explicit per-query relation loading in services

## Required Follow-Up After Editing an Entity

- **Generate a migration via CLI:** after modifying columns, constraints, indexes, or relations, apply existing migrations (`npm run migration:run`) and run `npm run migration:generate -- src/database/migrations/<MigrationName>` inside `nestjs-api`
- **Transitive entity arrays in tests:** if you add a bidirectional relation onto a shared entity (e.g., adding a relation on `User` or `Channel`), ensure integration suites passing explicit `entities: [...]` arrays to `createTestDataSource` / `getTestTypeOrmOptions` include the newly reachable entity so TypeORM metadata initialization does not fail
