---
trigger: glob
globs: "nestjs-project/**/*.dto.ts"
paths:
  - "nestjs-project/**/*.dto.ts"
description: "DTO conventions for input validation, strict whitelist compatibility, type coercion, and contract sync"
---

# DTO Rules

## Validation & Global Pipe Compatibility

- Global `ValidationPipe` (`src/common/configure-app.ts`) runs with `whitelist: true`, `forbidNonWhitelisted: true`, and `transform: true`:
  - **Every** accepted property on `@Body()`, `@Query()`, or `@Param()` DTOs **must** carry at least one `class-validator` decorator (`@IsString()`, `@IsEmail()`, `@IsNotEmpty()`, `@IsOptional()`, etc.) — undecorated or unknown fields are rejected with `400 VALIDATION_ERROR`
  - Apply `class-transformer` decorators (`@Type(() => Number)`, `@Transform(...)`) when type coercion is needed on query or path parameters
- Align `@MinLength()` / `@MaxLength()` bounds with module constants and database column widths (e.g., `varchar(50)`)

## Separation of Concerns & Contract Sync

- Create dedicated DTOs per operation or action: CRUD DTOs (`CreateChannelDto`, `UpdateChannelDto`, `QueryVideoDto`) and action DTOs (`RegisterDto`, `LoginDto`, `ConfirmEmailDto`, `ResetPasswordDto`)
- Never use a TypeORM entity class as a DTO — entities are persistence models, DTOs are HTTP contracts
- Verify `@nestjs/mapped-types` is present in `package.json` before importing `PartialType(CreateXDto)` (install inside the container and verify NestJS 11 compatibility via Context7 first if absent)
- When adding or modifying required DTO fields on existing endpoints, keep `nestjs-project/api.http` example payloads in sync
