---
scope_type: phase
related_phases: [2]
status: decided
date: 2026-04-07
scope_description: "Backend foundation for account lifecycle: password hashing, JWT auth, refresh-token rotation, email-confirmation/reset tokens, transactional email, request validation, error response standardization, rate limiting, channel nickname derivation, and email confirmation HTTP method."
covers_capabilities:
  - "Serviço de envio de e-mails transacionais"
  - "Cadastro de usuário com e-mail e senha"
  - "Criação automática do canal do usuário a partir do prefixo do e-mail"
  - "Confirmação de conta via e-mail com link de ativação"
  - "Login e controle de sessão do usuário"
  - "Logout"
  - "Recuperação de senha: solicitação via e-mail → link com token → redefinição"
depends_on_slices: []
---

# Technical Decisions — Account & Authentication (Backend)

_Subprojects in scope:_

- `nestjs-project/` — backend that delivers all account-lifecycle endpoints (register, confirm, resend confirmation, login, refresh, logout, forgot/reset password) plus transactional email, request validation, domain error filter, rate limiting, and channel nickname derivation.
- `next-frontend/` — UI screens (`Telas de cadastro, login, confirmação de conta e recuperação de senha`) belong to sibling slice `auth-frontend` — no frontend-only decision in this document (cross-layer HTTP error and confirmation-link semantics are covered by TD-07 and TD-11).

---

## TD-01: Password Hashing Algorithm

**Scope:** Backend

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Login e controle de sessão do usuário", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** User registration requires securely storing passwords. The choice of hashing algorithm impacts security against brute-force/GPU attacks and runtime performance.

**Options:**

### Option A: bcrypt

- Industry standard since 1999, adaptive cost factor. Uses `bcrypt` npm package (~800K weekly downloads). Fixed 4KB memory per hash.
- **Pros:** Battle-tested, mature ecosystem, widely understood, simple API (`bcrypt.hash(password, 10)`), excellent NestJS community examples.
- **Cons:** Fixed 4KB memory usage — vulnerable to GPU/ASIC attacks at scale. No memory-hardness tuning. Cost factor is the only knob.

### Option B: Argon2id

- Winner of the 2015 Password Hashing Competition. Uses `argon2` npm package. Hybrid mode (data-dependent + data-independent) resists both GPU and side-channel attacks. Configurable memory (64-128MB+), iterations, and parallelism.
- **Pros:** OWASP-recommended algorithm for new projects (2025+). Memory-hard — GPU/ASIC attacks are orders of magnitude more expensive. Three tunable parameters (memory, time, parallelism). Modern security standard.
- **Cons:** Requires native compilation (uses C bindings — may need build tools in Docker). Slightly more complex configuration (memory/time/parallelism params). Less NestJS-specific documentation compared to bcrypt.

**Recommendation:** Option B (Argon2id) — For a greenfield project in 2026, Argon2id is the OWASP-recommended choice. The native build dependency is a one-time Docker setup cost. The project has no legacy constraints favoring bcrypt. OWASP minimum: 19MiB memory, 2 iterations.

**Decision:** B (Argon2id)

**Libraries:** argon2

---

## TD-02: Auth Library Approach

**Scope:** Backend

**Capability:** Transversal — covers: "Login e controle de sessão do usuário", "Logout"

**Context:** NestJS offers two main paths for implementing JWT authentication: using the Passport.js integration (`@nestjs/passport`) or building custom guards directly with `@nestjs/jwt`. This affects code complexity, extensibility, and how auth strategies are organized.

**Options:**

### Option A: @nestjs/passport + @nestjs/jwt (Passport strategies)

- Official NestJS recipe. Uses Passport's strategy pattern: `LocalStrategy` for login (email/password), `JwtStrategy` for protected routes. Guards delegate to Passport for validation.
- **Pros:** Official NestJS documentation and recipe. Plugin architecture — easy to add OAuth, Google, GitHub login later. Well-established pattern with `LocalAuthGuard` and `JwtAuthGuard`. Separates credential validation from JWT validation cleanly.
- **Cons:** Adds abstraction layer (Passport's `validate()` callback pattern). Two extra dependencies (`passport`, `passport-jwt`). Slightly more boilerplate (strategy classes, guard classes). Magic behavior (Passport auto-attaches `req.user`).

### Option B: Custom guards with @nestjs/jwt only (no Passport)

- Build `AuthGuard` directly using NestJS `CanActivate` interface + `JwtService` for token verification. Login endpoint validates credentials manually in the service layer.
- **Pros:** Fewer dependencies (just `@nestjs/jwt`). Full control over the auth flow — no Passport abstractions. Simpler mental model — guard just verifies JWT, service handles login. Less boilerplate for a project that only needs email/password + JWT.
- **Cons:** No plugin architecture for future OAuth/social login. Must manually implement what Passport provides out of the box. Less alignment with official NestJS documentation. Harder to add new auth strategies later.

**Recommendation:** Option A (@nestjs/passport) — The project plan includes only email/password auth for now, but the plugin architecture costs little and future phases may add social login. Aligns with official NestJS docs, making onboarding and maintenance easier.

**Decision:** B (Custom guards with @nestjs/jwt only) — Chosen over `@nestjs/passport` during implementation to keep the dependency surface smaller; social login is not on the near-term roadmap, so the plugin-architecture benefit did not justify the extra abstraction layer.

**Libraries:** @nestjs/jwt

---

## TD-03: Refresh Token Strategy

**Scope:** Backend

**Capability:** Transversal — covers: "Login e controle de sessão do usuário", "Logout"

**Context:** JWT access tokens should be short-lived (15min). A refresh token strategy is needed to maintain sessions without forcing re-login. The choice affects security, database load, and complexity. Depends on TD-02 (auth approach).

**Options:**

### Option A: Refresh Token Rotation (stored in DB)

- Each refresh generates a new access token AND a new refresh token. The old refresh token is invalidated. If a reused (old) token is detected, all tokens for that user are revoked (theft detection). Tokens stored in a `refresh_tokens` table in PostgreSQL.
- **Pros:** Theft detection — reuse of an old token signals compromise and triggers revocation. Each token is single-use, limiting attack window. RFC-aligned pattern. No need for Redis — PostgreSQL (already in stack) suffices.
- **Cons:** DB write on every refresh (not just login). Race conditions possible if client sends concurrent refresh requests. More complex implementation (token family tracking, reuse detection). Slightly more DB schema complexity.

### Option B: Long-lived Refresh Token with Blacklist

- Refresh token issued at login, stored in DB. Remains valid until expiry (e.g., 30 days) or explicit revocation. On logout or password change, token is added to a blacklist. Access token refresh does NOT rotate the refresh token.
- **Pros:** Simpler implementation — no rotation logic or family tracking. Fewer DB writes (only on login, logout, and revocation). No race condition issues with concurrent requests. Straightforward revocation model.
- **Cons:** Stolen refresh token remains valid until expiry or manual revocation — no automatic theft detection. Blacklist grows over time (mitigated by TTL cleanup). Less secure than rotation against token theft.

### Option C: Token Versioning (per-user counter)

- Each user has a `tokenVersion` column. The version is included in the refresh token payload. On verification, the token's version is compared against the DB. Incrementing the version invalidates all existing refresh tokens for that user.
- **Pros:** Single DB column per user — minimal storage. O(1) lookup per refresh. Bulk revocation is trivial (increment version). No blacklist table or cleanup needed.
- **Cons:** All-or-nothing revocation — cannot revoke a single session/device without invalidating all. No theft detection. No per-device session management. Less granular than rotation or blacklist.

**Recommendation:** Option A (Refresh Token Rotation) — Provides the strongest security model with automatic theft detection. The DB write overhead is acceptable for a video platform (auth refresh is infrequent vs. video operations). PostgreSQL is already in the stack, so no new infrastructure needed. Race conditions can be mitigated with a short grace period for the old token.

**Decision:** A (Refresh Token Rotation)

---

## TD-04: Email Confirmation & Password Reset Tokens

**Scope:** Backend

**Capability:** Transversal — covers: "Confirmação de conta via e-mail com link de ativação", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** Two flows require tokens sent via email: account confirmation and password reset. The choice is between stateless JWT-based tokens (self-contained, verified by signature) and stateful random tokens stored in the database.

**Options:**

### Option A: JWT Signed Tokens (stateless)

- Generate a JWT with the user ID, purpose (confirm/reset), and expiration. Send as a URL parameter. Verify by checking signature and expiration — no DB lookup required.
- **Pros:** No database table needed for tokens. Self-contained — expiration is embedded. Simpler cleanup (tokens expire naturally). Less DB load.
- **Cons:** Cannot be revoked once issued (e.g., if user requests a second reset, the first token remains valid until expiry). Token appears in URL — JWTs are longer than random strings (~200+ chars). Payload is readable (base64) — must not contain sensitive data. If JWT secret is compromised, all tokens are compromised.

### Option B: Random Opaque Tokens in Database

- Generate a cryptographically random token (e.g., `crypto.randomBytes(32)`), hash it, store in a `tokens` table with user_id, type, expires_at, and used_at. Verify by looking up the hash in DB.
- **Pros:** Revocable — can invalidate previous tokens when a new one is requested. Shorter URLs (hex-encoded 32 bytes = 64 chars). Token is opaque — no data leakage. Per-token revocation and usage tracking (used_at). Independent of JWT secret.
- **Cons:** Requires a database table and cleanup job for expired tokens. DB lookup on every verification. Slightly more implementation work (table, hash storage, cleanup).

**Recommendation:** Option B (Random Opaque Tokens in DB) — Revocability is important: when a user requests a new password reset, previous tokens should be invalidated. The DB table is trivial to implement, and the tokens table can also serve future needs (e.g., API keys). Keeps email tokens decoupled from the JWT auth system.

**Decision:** B (Random Opaque Tokens in Database)

---

## TD-05: Email Sending Infrastructure

**Scope:** Backend

**Capability:** Serviço de envio de e-mails transacionais

**Context:** Phase 02 requires sending transactional emails: account confirmation and password recovery. The project needs an email sending solution compatible with NestJS. The architecture diagram mentions "Email Service (SMTP)" as a container.

**Options:**

### Option A: @nestjs-modules/mailer (Nodemailer wrapper)

- NestJS-native module built on Nodemailer. Supports SMTP, SES, and other Nodemailer transports. Integrates with template engines (Handlebars, Pug, EJS). Provides `MailerService` injectable via DI.
- **Pros:** NestJS-native DI integration (`MailerModule.forRoot()`). Built-in template engine support (Handlebars, EJS, etc.). Supports multiple transports. Active maintenance (~400K weekly downloads). Works with any SMTP server (MailHog/Mailpit for dev, real SMTP for prod).
- **Cons:** Adds a dependency layer on top of Nodemailer. Template engine adds another dependency (e.g., Handlebars). Configuration is more opinionated.

### Option B: Nodemailer directly

- Use `nodemailer` package directly, wrapped in a custom NestJS service. Full control over transport, templates, and sending logic.
- **Pros:** No wrapper overhead — direct Nodemailer API. Maximum flexibility. ~5M weekly downloads, most battle-tested Node.js email library. Zero NestJS-specific abstraction to learn.
- **Cons:** Must build NestJS integration manually (DI provider, config, module). Must handle templates manually (string interpolation or manual template engine setup). More boilerplate for something @nestjs-modules/mailer already solves.

### Option C: Resend (API service)

- Cloud email API with clean SDK. API-first approach — no SMTP configuration. Free tier: 3,000 emails/month.
- **Pros:** Best developer experience — clean API, React Email support. Managed deliverability and IP reputation. No SMTP server setup needed. Free tier sufficient for development and small-scale production.
- **Cons:** External service dependency — adds vendor lock-in. Requires internet access (no offline dev without mocking). Free tier limit may be constraining. Not SMTP-based — doesn't match the architecture diagram's "Email Service (SMTP)" container. API key management.

**Recommendation:** Option A (@nestjs-modules/mailer) — Best NestJS integration with minimal boilerplate. Supports SMTP (matching the architecture diagram), works with MailHog/Mailpit for local development without external dependencies, and scales to any SMTP provider in production. Template engine support (Handlebars) simplifies email formatting. No vendor lock-in.

**Decision:** A (@nestjs-modules/mailer)

**Libraries:** @nestjs-modules/mailer, handlebars

---

## TD-06: Request Validation Library

**Scope:** Backend

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Confirmação de conta via e-mail com link de ativação", "Login e controle de sessão do usuário", "Logout", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** Phase 02 introduces the first HTTP endpoints with user input (registration, login, password reset). A runtime validation library is needed to validate DTOs — rejecting invalid payloads before they reach the service layer. NestJS supports multiple approaches through its `ValidationPipe` and custom pipes.

**Options:**

### Option A: class-validator + class-transformer

- Decorator-based validation directly on TypeScript DTO classes. NestJS's built-in `ValidationPipe` uses class-validator under the hood. Over 80 built-in decorators (`@IsEmail()`, `@MinLength()`, `@IsString()`, etc.) plus support for custom validators. class-transformer handles plain-to-instance conversion (`transform: true`).
- **Pros:** First-class NestJS integration — `ValidationPipe` works out of the box with zero custom pipe code. Decorators co-located with the DTO class serve as documentation. Extensive decorator library covers most validation needs. Official NestJS documentation uses this approach. Supports nested validation, groups, and conditional rules.
- **Cons:** Relies on `reflect-metadata` and experimental decorators — TypeScript runtime coupling. Two separate packages needed (class-validator + class-transformer). Validation rules are not composable as schemas — harder to reuse outside DTOs. No type inference from validation rules (types and validators can drift apart).

### Option B: nestjs-zod (Zod schemas)

- Schema-first approach: define a Zod schema, then generate a DTO class via `createZodDto()`. Uses `ZodValidationPipe` (global or per-route) for validation. TypeScript types are inferred directly from the schema — single source of truth for types and validation.
- **Pros:** Single source of truth — types and validation rules cannot drift. Functional, composable schemas. Growing ecosystem (~5M weekly downloads for Zod). Works well for shared validation (frontend + backend). No dependency on `reflect-metadata` or experimental decorators.
- **Cons:** Requires `nestjs-zod` wrapper package (lower adoption than class-validator in NestJS). Different mental model from standard NestJS patterns — developers must learn Zod's API alongside NestJS. `createZodDto()` adds an abstraction layer. Less NestJS-specific documentation and examples. OpenAPI integration requires additional setup.

**Recommendation:** Option A (class-validator + class-transformer) — This is a backend-only project (no shared schemas with frontend), so Zod's single-source-of-truth advantage is less impactful. class-validator is the documented NestJS approach, and the project already uses decorators extensively (TypeORM entities, NestJS DI). Fewer integration surprises with NestJS 11.

**Decision:** A (class-validator + class-transformer)

**Libraries:** class-validator, class-transformer

---

## TD-07: Error Response Standardization

**Scope:** Cross-layer

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Confirmação de conta via e-mail com link de ativação", "Login e controle de sessão do usuário", "Logout", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** Phase 02 is the first phase introducing public HTTP endpoints. The error response format defined here becomes the contract for all subsequent phases. Consistent error responses are essential for frontend consumption and API usability. The choice affects how domain exceptions, validation errors, and framework errors are presented to clients.

**Options:**

### Option A: Custom Domain Exception Filter — `{ statusCode, error, message }`

- Create a `DomainException` base class with domain error codes (e.g., `EMAIL_ALREADY_EXISTS`). A custom `@Catch(DomainException)` exception filter maps these to `{ statusCode, error, message }`. A separate filter normalizes class-validator errors into the same shape. Framework `HttpException`s pass through NestJS's default handling.
- **Pros:** Domain error codes are explicit and typed — easy for clients to switch on `error` field. Clean separation between domain errors (business logic) and HTTP errors (framework). Error catalog is self-documenting and testable. Custom filters give full control over the response shape. The format is simple and lightweight.
- **Cons:** Two custom filters to maintain (domain + validation). Must keep error catalog in sync with exception classes. Framework errors (404, 500) still use NestJS's default format — slight inconsistency unless a catch-all filter is added.

### Option B: NestJS Default HttpException — `{ statusCode, message, error }`

- Use NestJS's built-in `HttpException` and subclasses (`ConflictException`, `UnauthorizedException`, etc.) directly. No custom exception filter needed — the built-in exception layer formats responses as `{ statusCode, message, error }` where `error` is the HTTP status name (e.g., "Conflict").
- **Pros:** Zero custom code — works out of the box. Consistent with NestJS conventions. Less code to maintain. All HTTP exceptions follow the same format automatically.
- **Cons:** The `error` field contains HTTP status names ("Conflict", "Unauthorized") — not machine-readable domain codes. Clients cannot distinguish between "wrong password" and "expired token" without parsing the `message` string. No typed error catalog. Harder to maintain consistent error documentation. Mixing domain semantics into HTTP exceptions pollutes the framework layer.

### Option C: RFC 9457 Problem Details — `{ type, title, status, detail, instance }`

- Implement the RFC 9457 (Problem Details for HTTP APIs) standard. Responses include a `type` URI for the error, `title` summary, `status` code, `detail` explanation, and `instance` URI. Requires a custom exception filter to format all errors in this shape.
- **Pros:** Industry standard (IETF RFC). Self-documenting via `type` URI. Extensible — custom fields are allowed. Supported by API tooling (OpenAPI, Swagger). Future-proof for complex API ecosystems.
- **Cons:** Overhead for a single-app project — `type` URIs need to be defined and maintained. More verbose response shape. NestJS has no built-in support — requires full custom implementation. Overkill for a project where the only consumer is a first-party Next.js frontend. Learning curve for developers unfamiliar with the RFC.

**Recommendation:** Option A (Custom Domain Exception Filter) — Provides machine-readable error codes that the Next.js frontend can switch on, without the overhead of RFC 9457's URI-based type system. The project is single-consumer (first-party frontend), so a simple `{ statusCode, error, message }` format with domain codes balances clarity and simplicity. The custom filter cost is low — two small files.

**Decision:** A (Custom Domain Exception Filter)

---

## TD-08: Rate Limiting Strategy

**Scope:** Backend

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Confirmação de conta via e-mail com link de ativação", "Login e controle de sessão do usuário", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** Auth endpoints (login, register, password reset) are prime targets for brute-force attacks. A rate limiting mechanism is needed to restrict the number of requests per IP within a time window. The project uses NestJS 11 with Express as the HTTP adapter.

**Options:**

### Option A: @nestjs/throttler

- Official NestJS rate limiting module. Provides `ThrottlerModule.forRoot()` configuration with `ttl` (ms) and `limit`. Uses a `ThrottlerGuard` that integrates with NestJS's guard system. Supports `@SkipThrottle()` and `@Throttle()` decorators for per-route overrides. In-memory storage by default, with pluggable stores for Redis/Memcached.
- **Pros:** Native NestJS module — DI integration, decorator-based overrides, guard lifecycle. Scoping via module imports (can restrict to specific modules). `@SkipThrottle()` decorator for exempting routes. Supports multiple named throttlers for different rate limits. Active maintenance by the NestJS team. v6 supports NestJS 11.
- **Cons:** In-memory storage by default — does not persist across restarts or scale across instances (acceptable for single-instance). Less granular than express-rate-limit (e.g., no built-in `ipv6Subnet` handling). Fewer external store adapters compared to express-rate-limit ecosystem.

### Option B: express-rate-limit

- Express middleware for rate limiting. Configured as a middleware function with `windowMs`, `limit`, and options for headers (standard `RateLimit-*` or legacy `X-RateLimit-*`). Applied via `app.use()` to specific paths or globally. Supports external stores (Redis, Memcached, MongoDB) for distributed deployments.
- **Pros:** Mature library (~8M weekly downloads). Built-in standard headers support (`RateLimit-*` per draft-8). `ipv6Subnet` handling for subnet-aware limiting. Large ecosystem of external stores. Simple middleware API.
- **Cons:** Express middleware — does not integrate with NestJS's guard/decorator system. Cannot use `@SkipThrottle()` or `@Throttle()` decorators — must apply middleware per path. Applied in `main.ts` or as NestJS middleware — outside the module/DI system. Harder to scope to specific modules. No native support for NestJS execution context (WebSocket, GraphQL).

**Recommendation:** Option A (@nestjs/throttler) — Native NestJS integration is decisive: the guard system allows scoping rate limiting to `AuthModule` only via module-level `APP_GUARD`, with `@SkipThrottle()` for exemptions. The project is single-instance with no distributed requirements, so in-memory storage is sufficient. Using express-rate-limit would bypass NestJS's DI and guard lifecycle for no clear benefit.

**Decision:** A (@nestjs/throttler)

**Libraries:** @nestjs/throttler

---

## TD-09: Refresh Token Format

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** TD-03 defined the refresh token strategy (rotation with family-based theft detection), but not the token format. Since every refresh operation requires a DB lookup (for rotation and reuse detection), the format choice is about what information the token carries, not whether DB access can be skipped. Depends on TD-02 (auth approach) and TD-03 (refresh strategy).

**Options:**

### Option A: JWT (signed token with payload)

- Refresh token is a JWT signed with a dedicated secret/key, carrying `userId`, `tokenFamily`, `jti` (unique ID) in the payload. On refresh, the `jti` is looked up in the DB to validate rotation state. Expiration is embedded via `exp` claim.
- **Pros:** Consistent format with access token — same signing/verification infrastructure (`@nestjs/jwt`). Payload carries structured data useful for logging and debugging without a DB query. `jti` claim provides a standard unique identifier. Expiration is self-contained via `exp`.
- **Cons:** Payload is base64-readable — leaks `userId` and `tokenFamily` if intercepted (mitigated by HTTPS). Longer than a random string (~200+ chars). Signature verification is technically redundant since DB lookup is mandatory (TD-03).

### Option B: Opaque (random bytes)

- Refresh token is a cryptographically random string (`crypto.randomBytes(32)`, hex-encoded = 64 chars). Stored in DB and looked up by hash on each refresh.
- **Pros:** No data leakage — token is meaningless without DB. Short (64 chars hex). No signing infrastructure needed for refresh tokens.
- **Cons:** Cannot extract any information without a DB query — even basic logging requires a lookup. Different handling from access tokens — two token formats in the codebase. No standard claims (`exp`, `jti`) — expiration must be tracked exclusively in DB.

**Recommendation:** Option B (Opaque) — Since DB lookup is mandatory (TD-03), JWT signature adds no security value. Opaque tokens are shorter, leak no data, and are simpler to generate.

**Decision:** A (JWT) — Consistency with the access token format is preferred. The team wants a single token infrastructure using `@nestjs/jwt` for both access and refresh tokens. Payload data (`userId`, `tokenFamily`) simplifies logging and debugging. Data leakage risk is acceptable given HTTPS enforcement.

**Libraries:** @nestjs/jwt

---

## TD-10: Channel Nickname Derivation, Sanitization & Collision Suffix

**Scope:** Backend

**Capability:** Criação automática do canal do usuário a partir do prefixo do e-mail

**Context:** During registration (`SI-02.6`), `project-plan.md` specifies that a channel is automatically created using the email prefix, and `channels.nickname` has a `varchar(50)` unique constraint used as a URL slug. A technical rule is needed for allowed characters, handling prefixes that yield no valid characters, and resolving nickname collisions.

**Options:**

### Option A: `[a-z0-9_]` sanitization (46-char cap), `user_<8>` fallback, and `_<3>` random suffix on collision (pre-check + savepoint retry)

- Lowercases the email prefix, strips any character outside `[a-z0-9_]`, and truncates to 46 characters to reserve 4 characters for collision handling within `varchar(50)`. If sanitization produces an empty string, falls back to `user_` + 8 random `[a-z0-9]` characters (`crypto.randomInt`). Before inserting, `ChannelsService` proactively checks whether the candidate nickname already exists (`existsBy`) and appends `_` + 3 random `[a-z0-9]` characters to avoid forcing unnecessary unique-constraint errors. If a concurrent signup still triggers a PostgreSQL unique violation (`23505`) on `nickname`, retries inside nested savepoints with a new suffix (up to 5 retries total).
- **Pros:** Safe, URL-friendly handles with no ambiguous punctuation; deterministic-length reservation guarantees `nickname.length <= 50` even after collision suffixing; avoids noisy DB constraint errors and savepoint rollbacks for known collisions while remaining race-safe under concurrency; cryptographically uniform `randomInt` avoids predictable sequential enumeration (`alice_1`, `alice_2`).
- **Cons:** Stripping dots/hyphens merges tokens (`alice.creator` -> `alicecreator`) instead of preserving separators; one lightweight indexed `EXISTS` check before `INSERT`; 3-character suffix space (`36^3 = 46,656`) relies on retry attempts under high collision density.

### Option B: Preserve hyphens (`[a-z0-9_-]`) / normalize separators to `_` and sequential numeric suffix (`_1`, `_2`)

- Replaces `.` and `-` with `_`, strips remaining invalid characters, and rejects registration (or requires a user-supplied handle) if the cleaned prefix is empty. Collisions query existing nicknames matching `prefix%` and append an incrementing integer (`_1`, `_2`, ...).
- **Pros:** More readable handles for dotted emails (`alice_creator`); deterministic collision resolution without randomness; familiar numbering scheme.
- **Cons:** Rejecting valid emails whose prefix lacks ASCII alphanumerics breaks registration UX; `LIKE 'prefix%'` + increment suffers from race conditions under concurrent signups unless serialized; exposes signup count for popular prefixes.

### Option C: Always generate random handles (`user_<8-12 chars>`) or append longer UUID fragments

- Ignores or minimally uses the email prefix and assigns a random handle (`user_<random>`) or appends an 8-character hex/UUID suffix to every channel at creation time.
- **Pros:** Virtually eliminates collisions and retry logic; uniform handle format with no empty-prefix edge cases.
- **Cons:** Poorer UX — contradicts `project-plan.md`'s expectation that the email prefix becomes the initial channel identity; longer, less memorable URL slugs even when no collision exists.

**Recommendation:** Option A (`[a-z0-9_]` sanitization, `user_<8>` fallback, and `_<3>` collision suffix with pre-check + savepoint retry) — Balances clean URL slugs derived from the email prefix with guaranteed `varchar(50)` bounds, resilient registration for edge-case email prefixes, clean avoidance of avoidable unique-constraint errors via indexed pre-check, and race-safe recovery via PostgreSQL unique constraints.

**Decision:** A (`[a-z0-9_]` sanitization, `user_<8>` fallback, and `_<3>` collision suffix with pre-check + savepoint retry)

---

## TD-11: Email Confirmation Endpoint HTTP Method

**Scope:** Cross-layer

**Capability:** Confirmação de conta via e-mail com link de ativação

**Context:** Confirmation emails include a clickable link (`<a href="${APP_URL}/auth/confirm-email?token=...">`) that browsers always open via HTTP `GET`. Initially `SI-02.7` implemented `POST /auth/confirm-email` expecting `{ token }` in the JSON body, creating a mismatch with direct browser links before the frontend exists. Password reset (`POST /auth/reset-password`) still requires a JSON body because it carries `new_password`.

**Options:**

### Option A: `GET /auth/confirm-email?token=<token>` (query parameter)

- Expose confirmation directly as `GET /auth/confirm-email` validating `token` from the query string via `ConfirmEmailDto` and global `ValidationPipe`.
- **Pros:** Clicking the link in the confirmation email works directly in any browser without requiring an intermediate frontend page; aligns the API route with the exact URL rendered in `confirmation.hbs`.
- **Cons:** Query parameters can appear in HTTP access logs or `Referer` headers; `GET` triggers a state change (email prefetchers/scanners could consume the token prematurely).

### Option B: Keep `POST /auth/confirm-email` (JSON body) with frontend intermediary page

- Email links to a Next.js frontend route (e.g., `FRONTEND_URL/confirm-email#token=...`), which extracts the token client-side and submits `POST /auth/confirm-email` with `{ token }` in the JSON body.
- **Pros:** Strictly adheres to HTTP idempotency/safety semantics (`POST` for state mutation); URL fragment `#token=...` never hits server logs; resilient against email link scanners.
- **Cons:** Cannot be confirmed directly via browser link until the Next.js frontend is initialized.

**Recommendation:** Option B (`POST` via frontend intermediary) — Better HTTP semantics and token privacy once the frontend exists; Option A is pragmatic when direct browser-link confirmation against the API is desired before the frontend is built.

**Decision:** A (`GET /auth/confirm-email?token=<token>`) — Chosen to align the API endpoint directly with the clickable confirmation link opened via `GET` in the browser (`SI-02.17`). `POST /auth/reset-password` remains `POST` with JSON body.

---

## Decisions Summary

| ID    | Scope       | Decision                            | Recommendation                                         | Choice                                                 |
| ----- | ----------- | ----------------------------------- | ------------------------------------------------------ | ------------------------------------------------------ |
| TD-01 | Backend     | Password Hashing Algorithm          | Argon2id                                               | B (Argon2id)                                           |
| TD-02 | Backend     | Auth Library Approach               | @nestjs/passport + @nestjs/jwt                         | B (Custom guards with @nestjs/jwt only)                |
| TD-03 | Backend     | Refresh Token Strategy              | Rotation (stored in DB)                                | A (Refresh Token Rotation)                             |
| TD-04 | Backend     | Email Confirmation & Reset Tokens   | Random opaque tokens in DB                             | B (Random Opaque Tokens in Database)                   |
| TD-05 | Backend     | Email Sending Infrastructure        | @nestjs-modules/mailer                                 | A (@nestjs-modules/mailer)                             |
| TD-06 | Backend     | Request Validation Library          | class-validator + class-transformer                    | A (class-validator + class-transformer)                |
| TD-07 | Cross-layer | Error Response Standardization      | Custom Domain Exception Filter                         | A (Custom Domain Exception Filter)                     |
| TD-08 | Backend     | Rate Limiting Strategy              | @nestjs/throttler                                      | A (@nestjs/throttler)                                  |
| TD-09 | Backend     | Refresh Token Format                | Opaque (random bytes)                                  | A (JWT)                                                |
| TD-10 | Backend     | Channel Nickname & Collision Suffix | `[a-z0-9_]`, `user_<8>`, pre-check + `_<3>`            | A (`[a-z0-9_]`, `user_<8>`, pre-check + `_<3>`)        |
| TD-11 | Cross-layer | Email Confirmation HTTP Method      | `POST` via frontend intermediary                       | A (`GET /auth/confirm-email?token=<token>`)            |
