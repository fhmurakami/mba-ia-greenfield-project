---
trigger: glob
globs: "nestjs-project/**/*.controller.ts"
paths:
  - "nestjs-project/**/*.controller.ts"
description: "Controller conventions — REST compliance, global JWT/throttler decorators, HTTP status codes, and filter delegation"
---

# Controller Rules

## Global Authentication & Rate-Limiting Decorators

- **Protected by default (`JwtAuthGuard`):** every endpoint across all controllers requires a valid Bearer JWT automatically. Decorate public endpoints explicitly with `@Public()` (deciding per route when creating any new controller), and extract authenticated user claims via `@CurrentUser()` or `@CurrentUser('sub')` (typed with `JwtPayload` from `src/auth/auth.types.ts`). Do not apply `JwtAuthGuard` locally with `@UseGuards()` — it is already global. (For auth-internal token/rotation rules, see `.agents/rules/auth-jwt.md`.)
- **Global rate-limiting awareness (`ThrottlerGuard`):** `ThrottlerGuard` is also registered globally via `APP_GUARD`. On non-auth controllers, explicitly apply `@SkipThrottle()` or a route/controller-specific `@Throttle(...)` policy so endpoints do not inherit unintended auth rate limits

## REST Compliance & HTTP Semantics

- Use the HTTP method decorator (`@Get`, `@Post`, `@Patch`, `@Delete`) matching the operation semantics
- **Status codes:**
  - `@Post()` already defaults to `201 Created` for resource creation — do not add a redundant `@HttpCode(201)`
  - Use `@HttpCode(HttpStatus.OK)` (`200`) on non-resource-creating `POST` actions that return a body (e.g., `login`, `refresh`)
  - Use `@HttpCode(HttpStatus.NO_CONTENT)` (`204`) with `Promise<void>` return type on actions and `DELETE` endpoints that return no body (e.g., `logout`, `forgot-password`, `resend-confirmation`)
- **Direct browser/email links:** endpoints opened directly via clickable `<a href="...">` links in emails or browsers (without an intermediate frontend page) must use `@Get()` with `@Query() dto` — browsers always follow links via `GET`, never `POST`
- Use plural nouns for resource collections (`@Controller('users')`, `@Controller('channels')`) and nest sub-resources cleanly (`@Controller('channels/:channelId/videos')`)
- Keep `nestjs-project/api.http` updated whenever routes or request/response contracts are added or changed

## OpenAPI Documentation

Every controller must be documented with `@nestjs/swagger` decorators. Adding or modifying an endpoint without OpenAPI annotations — or without regenerating `nestjs-project/openapi.json` and `next-frontend/lib/api/schema.d.ts` — is incomplete, because `openapi.json` is the contract consumed by `next-frontend/`.

### Class level

- Annotate the controller with `@ApiTags('Resource')` and register the matching tag description via `.addTag(...)` in `nestjs-project/src/common/setup-swagger.ts`.

### Method level

Every handler must declare:

- `@ApiOperation({ summary, description })` — concise `summary` and non-empty `description` explaining the endpoint's behavior.
- `@ApiBody({ type, description })`, `@ApiQuery(...)`, or `@ApiParam(...)` with descriptions when applicable.
- An explicit success response decorator (`@ApiOkResponse`, `@ApiCreatedResponse`, `@ApiNoContentResponse`) with a non-empty `description`, a named response DTO `type` (never an inline anonymous return type), and a concrete `example` when the response has a body. `204 No Content` responses carry no body and must not declare `type` or `schema`.
- An explicit error response decorator (`@ApiBadRequestResponse`, `@ApiUnauthorizedResponse`, `@ApiForbiddenResponse`, `@ApiConflictResponse`, `@ApiTooManyRequestsResponse`, etc.) for **every** predictable error status, using `type: ErrorResponseDto`, a non-empty `description`, and concrete `example` or `examples` reflecting real domain error codes (`VALIDATION_ERROR`, `EMAIL_ALREADY_EXISTS`, `INVALID_CREDENTIALS`, etc.).

```typescript
@Public()
@ApiSecurity({})
@Post('register')
@ApiOperation({
  summary: 'Register a new user account',
  description:
    'Creates a new user account in unconfirmed state and sends an email confirmation link.',
})
@ApiBody({ type: RegisterDto, description: 'Credentials for creating the new user account.' })
@ApiCreatedResponse({
  description: 'User account created successfully; confirmation email dispatched.',
  type: AuthUserResponseDto,
  example: { id: '550e8400-e29b-41d4-a716-446655440000', email: 'user@example.com' },
})
@ApiConflictResponse({
  description: 'An account with the provided email already exists.',
  type: ErrorResponseDto,
  example: {
    statusCode: 409,
    error: 'EMAIL_ALREADY_EXISTS',
    message: 'Email is already registered',
  },
})
register(@Body() dto: RegisterDto): Promise<AuthUserResponseDto> { ... }
```

### Shared error envelope

All error responses must reference the shared `ErrorResponseDto` (`nestjs-project/src/common/dto/error-response.dto.ts`) via `type: ErrorResponseDto`. Do not invent ad-hoc error shapes or inline error schemas — every endpoint returns the standardized `{ statusCode, error, message }` envelope.

### Authentication metadata

`DocumentBuilder` in `src/common/setup-swagger.ts` registers global Bearer JWT security (`addSecurityRequirements('bearer')`):

- **Protected handlers** (without `@Public()`) must include `@ApiBearerAuth()`.
- **Public handlers** (with `@Public()`) must include `@ApiSecurity({})` to clear the global Bearer requirement and must **not** include `@ApiBearerAuth()`.

### Contract sync & canonical example

- Whenever routes or OpenAPI metadata change, regenerate `nestjs-project/openapi.json` (`npm run openapi:generate` inside `nestjs-api`) and sync `next-frontend/lib/api/schema.d.ts` (`npm run api:types` in `next-frontend/`).
- Canonical reference: `nestjs-project/src/auth/auth.controller.ts`.

## Thin Delegation — No `try/catch` in Controllers

Controllers receive HTTP requests, delegate to services, and return the response. Never wrap service calls in `try/catch` or return manually crafted `{ error: '...' }` objects — let exceptions propagate naturally to the global exception filters registered in `configureApp(app)`:

```typescript
@Get(':id')
async findOne(@Param('id') id: string): Promise<UserResponse> {
  return this.usersService.findById(id);
}
```
