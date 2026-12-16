---
libs:
  "argon2":
    version: "0.41.1"
    context7_id: "/ranisalt/node-argon2"
    fetched_at: "2026-12-16T09:07:43-03:00"
  "@nestjs/jwt":
    version: "11.0.2"
    context7_id: "/nestjs/jwt"
    fetched_at: "2026-12-16T09:07:43-03:00"
  "@nestjs-modules/mailer":
    version: "2.3.10"
    context7_id: "/nest-modules/mailer"
    fetched_at: "2026-12-16T09:07:43-03:00"
  "handlebars":
    version: "4.7.10"
    context7_id: "/handlebars-lang/handlebars.js"
    fetched_at: "2026-12-16T09:07:43-03:00"
  "class-validator":
    version: "0.14.4"
    context7_id: "/typestack/class-validator"
    fetched_at: "2026-12-16T09:07:43-03:00"
  "class-transformer":
    version: "0.5.1"
    context7_id: "/typestack/class-transformer"
    fetched_at: "2026-12-16T09:07:43-03:00"
  "@nestjs/throttler":
    version: "6.8.0"
    context7_id: "/nestjs/throttler"
    fetched_at: "2026-12-16T09:07:43-03:00"
sources_mtime:
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-15 11:59:02.679701564 -0300"
---

# Library References

### argon2

_Context7 ID: `/ranisalt/node-argon2` — cross-checked against installed `argon2@0.41.1`._

- **`argon2.hash(password, options?)`**:
  - Defaults to `argon2id` (`type: argon2.argon2id`) and returns an encoded PHC string containing algorithm, parameters, salt, and hash.
  - Configurable parameters via `options`: `memoryCost` (KiB, OWASP minimum 19 MiB = `19456`), `timeCost` (iterations, OWASP minimum `2`), `parallelism`.
- **`argon2.verify(digest, password)`**:
  - Returns `Promise<boolean>` using constant-time comparison and reads parameters directly from the stored PHC string.

### @nestjs/jwt

_Context7 ID: `/nestjs/jwt` — cross-checked against installed `@nestjs/jwt@11.0.2`._

- **`JwtModule.registerAsync({ imports, inject, useFactory })`**:
  - Configures default `secret` and `signOptions` from typed `@nestjs/config` providers.
- **`JwtService.signAsync(payload, options?)` & `JwtService.verifyAsync<T>(token, options?)`**:
  - Support per-call `secret` and `expiresIn` overrides for separate access and refresh token secrets.
  - Custom NestJS `CanActivate` guards extract the Bearer token from `Authorization` headers and verify it via `jwtService.verifyAsync`.

### @nestjs-modules/mailer

_Context7 ID: `/nest-modules/mailer` — cross-checked against installed `@nestjs-modules/mailer@2.3.10`._

- **`MailerModule.forRootAsync({ imports, inject, useFactory })`**:
  - Configures SMTP `transport` (`host`, `port`, `secure`, `auth`), `defaults.from`, and `template: { dir, adapter: new HandlebarsAdapter(), options: { strict: true } }`.
- **`MailerService.sendMail({ to, from?, subject, template, context })`**:
  - Renders the specified `.hbs` template with `context` variables and sends via Nodemailer transport (Mailpit in local dev).

### handlebars

_Context7 ID: `/handlebars-lang/handlebars.js` (Context7 served `v4.7.8`) — cross-checked against installed `handlebars@4.7.10`._

- **Interpolation & escaping**:
  - `{{var}}` HTML-escapes interpolated values by default; `{{{var}}}` outputs raw unescaped strings.
- **Built-in helpers & strict mode**:
  - Built-in block helpers include `{{#if}}`, `{{#unless}}`, `{{#each}}`, and `{{#with}}`.
  - Setting `strict: true` in `HandlebarsAdapter` template options throws an error if a referenced template variable is missing from `context`.

### class-validator

_Context7 ID: `/typestack/class-validator` (Context7 served `v0.14.0`) — cross-checked against installed `class-validator@0.14.4`._

- **Validation decorators**:
  - `@IsEmail()`, `@IsString()`, `@IsNotEmpty()`, `@MinLength(n)`, `@MaxLength(n)`, `@Matches(pattern)`.
- **NestJS `ValidationPipe` integration**:
  - Pairs with global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` to reject unexpected fields and enforce DTO schemas before controller handlers execute.

### class-transformer

_Context7 ID: `/typestack/class-transformer` — cross-checked against installed `class-transformer@0.5.1`._

- **Transformation & serialization**:
  - Works with `ValidationPipe({ transform: true })` to instantiate DTO classes from plain JSON payloads and run `@Transform(...)` decorators.
  - `@Exclude()` and `@Expose()` control response DTO projection alongside `ClassSerializerInterceptor` or explicit mapping.

### @nestjs/throttler

_Context7 ID: `/nestjs/throttler` — cross-checked against installed `@nestjs/throttler@6.8.0`._

- **`ThrottlerModule.forRoot([{ name?, ttl, limit }])`**:
  - Configures rate-limiting windows (`ttl` in milliseconds in v6) and max requests (`limit`).
- **Guard scoping & route overrides**:
  - Register `{ provide: APP_GUARD, useClass: ThrottlerGuard }` inside `AuthModule` to scope rate limiting to auth endpoints.
  - Override per-route limits with `@Throttle({ default: { limit, ttl } })` or exempt endpoints with `@SkipThrottle()`.
