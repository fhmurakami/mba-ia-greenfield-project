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

## OpenAPI Documentation

DTOs are the source of truth for request, query, and response schemas in `nestjs-project/openapi.json` (and the generated `next-frontend/lib/api/schema.d.ts`). Field-level documentation belongs on the DTO; controllers document operations and status responses.

### CLI plugin + explicit metadata

- `nestjs-project/nest-cli.json` (mirrored in `nestjs-project/test/swagger-plugin.transformer.js`) runs the `@nestjs/swagger` CLI plugin with `classValidatorShim: true` and `introspectComments: false`.
- **Do not duplicate validation bounds in `@ApiProperty`:** let `classValidatorShim: true` derive `minLength`, `maxLength`, `minimum`, `maximum`, etc. from `class-validator` decorators so Swagger metadata never drifts from runtime validation.
- **Annotate every DTO property explicitly** with `@ApiProperty` (or `@ApiPropertyOptional` for optional fields) providing a non-empty `description`, a concrete `example`, and `format` when applicable (`email`, `uuid`, `date-time`, `password`):

```typescript
export class RegisterDto {
  @ApiProperty({
    description: 'Email address for the new account (normalized to lowercase).',
    format: 'email',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    description: 'Account password (between 8 and 128 characters).',
    format: 'password',
    example: 'Str0ngP@ssword!',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
```

- **Polymorphic / union types** (e.g., `string | string[]`) cannot be inferred by the CLI plugin — declare `oneOf` explicitly in `@ApiProperty({ oneOf: [...] })`.
- **Named response DTOs:** define dedicated `*-response.dto.ts` classes (e.g., `AuthUserResponseDto`, `AuthTokensResponseDto`) rather than returning inline anonymous object types from controllers.
- **Reuse the shared error envelope:** reuse `ErrorResponseDto` (`nestjs-project/src/common/dto/error-response.dto.ts`) across all modules — do not create per-module error DTOs.
- **Plugin config parity:** if `@nestjs/swagger` CLI plugin options change in `nestjs-project/nest-cli.json`, keep `nestjs-project/test/swagger-plugin.transformer.js` identical and bump `version` to invalidate the `ts-jest` cache.

Canonical examples: `nestjs-project/src/auth/dto/register.dto.ts` (request DTO), `nestjs-project/src/auth/dto/auth-user-response.dto.ts` (response DTO), and `nestjs-project/src/common/dto/error-response.dto.ts` (shared error envelope).

## Separation of Concerns & Contract Sync

- Create dedicated DTOs per operation or action: CRUD DTOs (`CreateChannelDto`, `UpdateChannelDto`, `QueryVideoDto`) and action DTOs (`RegisterDto`, `LoginDto`, `ConfirmEmailDto`, `ResetPasswordDto`)
- Never use a TypeORM entity class as a DTO — entities are persistence models, DTOs are HTTP contracts
- Verify `@nestjs/mapped-types` is present in `package.json` before importing `PartialType(CreateXDto)` (install inside the container and verify NestJS 11 compatibility via Context7 first if absent)
- When adding or modifying required DTO fields on existing endpoints, keep `nestjs-project/api.http` example payloads in sync
