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

## Thin Delegation — No `try/catch` in Controllers

Controllers receive HTTP requests, delegate to services, and return the response. Never wrap service calls in `try/catch` or return manually crafted `{ error: '...' }` objects — let exceptions propagate naturally to the global exception filters registered in `configureApp(app)`:

```typescript
@Get(':id')
async findOne(@Param('id') id: string): Promise<UserResponse> {
  return this.usersService.findById(id);
}
```
