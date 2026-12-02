---
trigger: glob
globs: "nestjs-project/src/auth/**"
paths:
  - "nestjs-project/src/auth/**"
description: "Auth domain invariants — refresh-token jti, rotation grace window, session revocation, and global guard registration"
---

# Auth & JWT Rules

## Unique `jti` Claim on Refresh JWTs

Every refresh JWT signed by `AuthService` **must** carry a unique `jti` (`randomUUID()`):

```typescript
import { randomUUID } from 'node:crypto';

const payload: RefreshTokenPayload = {
  sub: userId,
  family,
  jti: randomUUID(),
};
```

JWT signatures are deterministic over `(header, payload, secret)` and the `iat` claim only has 1-second resolution. Without a unique `jti`, two refresh tokens issued in the same second for the same `sub` and `family` produce identical strings and identical SHA-256 `token_hash` values, breaking refresh-token rotation.

## Refresh-Token Rotation & Grace-Window Invariants

- Each refresh atomically revokes the presented token (`revoked_at: IsNull()`) and persists a new token in the same `family`.
- **Grace window (`REFRESH_GRACE_PERIOD_MS`):** concurrent client requests that present the just-rotated token within the grace window receive the newly rotated token without creating extra rows or revoking the family.
- **Revoked-family guard (critical):** before returning a grace-cached token, verify that the `family` still has an active (non-revoked, non-expired) token in the database. If the family was revoked (by logout, password reset, or prior reuse detection), throw `InvalidTokenException` — never re-open a revoked session via the grace cache.
- **Reuse outside the grace window:** revoke every non-revoked token in the `family` **outside** any rolling-back transaction before throwing `TokenReuseDetectedException`.

## Logout, Password Reset & Verification Tokens

- Both `logout` and `resetPassword` must revoke all active refresh tokens for the user (`revoked_at: IsNull()`), invalidating any subsequent refresh attempts (including within the grace window).
- Email confirmation and password reset share the parameterized verification-token helpers (`VerificationTokenType.EMAIL_CONFIRMATION` / `VerificationTokenType.PASSWORD_RESET`) — do not duplicate token hashing, invalidation, or consumption logic per flow.

## Global Guards Registration

- `AuthModule` registers `ThrottlerGuard` followed by `JwtAuthGuard` as `APP_GUARD` providers. Keep that order so rate limiting executes prior to JWT verification, and keep `@Public()` / `@CurrentUser()` conventions in sync with `.agents/rules/nestjs-controllers.md`.
