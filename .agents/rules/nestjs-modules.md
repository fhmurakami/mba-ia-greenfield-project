---
trigger: glob
globs: "nestjs-project/src/**/*.module.ts"
paths:
  - "nestjs-project/src/**/*.module.ts"
description: "NestJS module structure, entity registration in forFeature, strict service encapsulation, typed async config, and APP_GUARD scope"
---

# NestJS Module Structure

## Property Order & Entity Registration

- `@Module()` property order: `imports` → `controllers` → `providers` → `exports`
- `TypeOrmModule.forFeature([...])` goes in the owning domain module's `imports`, never in `AppModule`
- **Register every entity in `TypeOrmModule.forFeature([Entity])` of its owning module:** even with `autoLoadEntities: true` in `AppModule`, NestJS only discovers an entity if an imported module registers it via `forFeature`. Forgetting this produces no build error, causing runtime metadata/repository failures when the entity is queried. Whenever you create or move an entity, immediately add it to its owning module's `forFeature([...])`
- `AppModule` only wires global infrastructure (`ConfigModule.forRoot`, `TypeOrmModule.forRootAsync`) and domain modules — no business providers

## Strict Encapsulation & Shared Infrastructure

- Export **only** the domain `Service` (e.g., `exports: [ChannelsService]`, `exports: [UsersService]`) — **never** export `TypeOrmModule` or `Repository<Entity>` outside its owning module
- Only export providers or configured infrastructure modules (such as `AuthModule` exporting `JwtModule`) that other modules genuinely consume; consumer test modules (`TestingModule`) must import those same dependencies so NestJS DI resolves cleanly

## Dynamic Module Configuration

- Configure dynamic infrastructure modules (`JwtModule.registerAsync`, `ThrottlerModule.forRootAsync`, `MailerModule.forRootAsync`, `TypeOrmModule.forRootAsync`) by injecting typed config namespaces (`inject: [authConfig.KEY]` with `(auth: ConfigType<typeof authConfig>) => ...`) — never read `process.env` directly inside a module

## Global `APP_*` Providers

- Any `APP_GUARD`, `APP_FILTER`, `APP_PIPE`, or `APP_INTERCEPTOR` registered in a feature module's `providers` array is **global across the entire NestJS application**, not scoped to that module alone
- Multiple global guards execute in their registration order (for example, `ThrottlerGuard` is registered before `JwtAuthGuard` in `AuthModule` so rate limiting runs prior to JWT verification)
- Before registering or modifying an `APP_*` provider, account for its impact on every other module and controller (`@Public()`, `@SkipThrottle()`)
