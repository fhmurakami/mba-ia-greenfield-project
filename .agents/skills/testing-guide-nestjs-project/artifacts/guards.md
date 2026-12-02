> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Guards (`*.guard.ts`)

## What to test

This project implements authentication guards directly with `@nestjs/jwt` (`CanActivate` + `JwtService`, without Passport) and delegates domain authorization rules (such as resource ownership) to domain services:

- **`@Public()` bypass** — public endpoints succeed even when no token or an expired/invalid `Authorization` header is sent
- **Bearer token validation** — missing, non-Bearer, malformed, wrong-secret, or expired tokens return `401 Unauthorized`; case-insensitive `Bearer` scheme matching per RFC 9110 works and attaches `JwtPayload` to `request.user`
- **Service-delegated authorization** — ownership/permission guards allow authorized users and reject unauthorized ones (`403`)
- **`APP_GUARD` execution order** — `ThrottlerGuard` runs prior to `JwtAuthGuard` so unauthenticated floods against protected endpoints are still rate-limited

## Layer assignment

| Scenario                                                          | Unit                      | E2E | Why                                                                                  |
| ----------------------------------------------------------------- | ------------------------- | --- | ------------------------------------------------------------------------------------ |
| Custom JWT guard (`JwtAuthGuard` using `@nestjs/jwt` + Reflector) | ✅ (with real `JwtModule`) | ✅  | Unit tests header parsing, `@Public()`, and real JWT verification; E2E tests HTTP wiring |
| Guard delegating ownership/role check to a domain service         | ❌ Skip (unless complex)  | ✅  | Domain rule is tested in the service; E2E proves route protection                    |

## Setup pattern — Unit (`JwtAuthGuard` with real `JwtModule`)

```typescript
// src/auth/guards/jwt-auth.guard.spec.ts
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: JwtService;
  let reflector: Reflector;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'test-access-secret',
          signOptions: { expiresIn: '15m' },
        }),
      ],
      providers: [JwtAuthGuard, Reflector],
    }).compile();

    guard = moduleRef.get(JwtAuthGuard);
    jwtService = moduleRef.get(JwtService);
    reflector = moduleRef.get(Reflector);
  });

  it('should attach verified JwtPayload to request.user for valid Bearer token', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const token = await jwtService.signAsync({ sub: 'u-1', email: 'a@b.com' });
    const req: Record<string, unknown> = {
      headers: { authorization: `Bearer ${token}` },
    };

    const ctx = {
      getHandler: () => jest.fn(),
      getClass: () => class TestController {},
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual(expect.objectContaining({ sub: 'u-1', email: 'a@b.com' }));
  });
});
```

## Examples from project

- **Implemented:**
  - `JwtAuthGuard` (`src/auth/guards/jwt-auth.guard.ts`) — unit-tested with real `JwtModule` in `src/auth/guards/jwt-auth.guard.spec.ts` and E2E-tested in `test/auth.e2e-spec.ts`
  - `ThrottlerGuard` (`@nestjs/throttler`, registered via `APP_GUARD` in `AuthModule`) — E2E-tested in `test/auth.e2e-spec.ts`
- **Upcoming:** `ChannelOwnerGuard`, `VideoOwnerGuard` (delegating ownership checks to `ChannelsService` / `VideosService`)
