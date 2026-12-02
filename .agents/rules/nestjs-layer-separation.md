---
trigger: glob
globs: "nestjs-project/**/*.guard.ts, nestjs-project/**/*.interceptor.ts, nestjs-project/**/*.pipe.ts, nestjs-project/**/*.filter.ts, nestjs-project/**/*.exception.ts, nestjs-project/src/common/configure-app.ts"
paths:
  - "nestjs-project/**/*.guard.ts"
  - "nestjs-project/**/*.interceptor.ts"
  - "nestjs-project/**/*.pipe.ts"
  - "nestjs-project/**/*.filter.ts"
  - "nestjs-project/**/*.exception.ts"
  - "nestjs-project/src/common/configure-app.ts"
description: "HTTP pipeline artifacts (guards, interceptors, pipes, filters), DomainException contract, and shared configureApp bootstrap"
---

# HTTP Pipeline & Exception Rules

## Guards, Interceptors, Pipes, and Filters Must Delegate Domain Logic

Pipeline artifacts handle cross-cutting infrastructure concerns (JWT verification, rate limiting, input transformation, logging, HTTP error formatting) — **never** core business rules. Whenever a guard, pipe, interceptor, or filter needs a domain decision (such as resource ownership or account status), inject and call the owning `Service`:

```typescript
@Injectable()
export class ChannelOwnerGuard implements CanActivate {
  constructor(private readonly channelsService: ChannelsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return this.channelsService.isOwner(
      request.params.channelId,
      request.user.sub,
    );
  }
}
```

## Guards & Metadata Conventions (`*.guard.ts`)

- Authentication uses `@nestjs/jwt` directly (`CanActivate` + `JwtService`, without `@nestjs/passport`)
- Global guards reading route metadata (`IS_PUBLIC_KEY`, etc.) must check both handler and class targets via `this.reflector.getAllAndOverride<boolean>(KEY, [context.getHandler(), context.getClass()])`
- Match `Authorization` schemes case-insensitively (`Bearer` per RFC 9110) and type `request.user` via `JwtPayload` / `AuthenticatedRequest` (`src/auth/auth.types.ts`)

## Domain Exceptions & Standardized Error Filters (`*.exception.ts`, `*.filter.ts`)

- All domain errors extend `DomainException` (`src/common/exceptions/domain.exception.ts`) with an explicit `UPPER_SNAKE_CASE` `errorCode` and `httpStatus`
- `DomainExceptionFilter` and `ValidationExceptionFilter` normalize error responses to `{ statusCode, error, message }` — never leak raw stack traces or database driver details to HTTP clients

## Shared Application Bootstrap (`configure-app.ts`)

- Global pipes (`ValidationPipe`), global filters (`DomainExceptionFilter`, `ValidationExceptionFilter`), and any future global interceptors or prefixes **must** be registered inside `configureApp(app)` (`src/common/configure-app.ts`) so `src/main.ts` and HTTP E2E suites stay identical
