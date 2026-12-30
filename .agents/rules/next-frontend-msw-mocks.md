---
trigger: glob
globs: "next-frontend/mocks/**, next-frontend/vitest.*, next-frontend/**/*.integration-spec.ts, next-frontend/**/*.integration-spec.tsx"
paths:
  - "next-frontend/mocks/**"
  - "next-frontend/vitest.*"
  - "next-frontend/**/*.integration-spec.ts"
  - "next-frontend/**/*.integration-spec.tsx"
description: "Schema-driven MSW (openapi-msw + msw/node) handler authoring, Vitest lifecycle, fixtures/faults, and BFF/component integration test patterns"
---

# next-frontend — MSW Mocks & Integration Rules

These rules govern MSW handler authoring (`mocks/http.ts`, `mocks/handlers/<domain>.ts`, `mocks/handlers.ts`, `mocks/fixtures/<domain>.ts`, `mocks/errors.ts`, `mocks/server.ts`, `vitest.setup.ts`, and per-test `server.use(...)` overrides) and Vitest integration suites (`*.integration-spec.ts(x)`), per `next-frontend-openapi-typing/TD-05` and `next-frontend-msw-foundation/TD-01..05`.

## Shared MSW Layout (`next-frontend/mocks/`)

- `mocks/http.ts` — exports `TEST_API_URL` and two schema-typed `openapi-msw` factories (never imports `@/lib/env`):
  - `TEST_API_URL = process.env.API_URL || "http://nestjs-api:3000"` for dual-env (`node` + `jsdom`) compatibility without triggering client-access errors from `@/lib/env`.
  - `nestHttp = createOpenApiHttp<paths>({ baseUrl: TEST_API_URL })` for upstream API mocks in BFF Route Handler / server tests.
  - `bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" })` for same-origin BFF mocks in Client Component integration tests.
- `mocks/handlers/<domain>.ts` — per-domain baseline happy-path handlers (`health.ts`, `auth.ts`, and future `videos.ts`, `channels.ts`, `comments.ts`, `likes.ts`, `search.ts`). One handler per `(method, path)` OpenAPI operation (with shared `Authorization: Bearer <token>` guard on protected upstream routes); per-test error/edge scenarios layer via `server.use(...)`.
- `mocks/handlers.ts` — barrel composing `nestHandlers`, `bffHandlers`, and combined `handlers` from `mocks/handlers/*` (each new phase appends one domain import + spread).
- `mocks/fixtures/<domain>.ts` — stateless deterministic fixture builders (`buildX(overrides: Partial<X> = {}): X`) typed via `@/lib/api/contracts`.
- `mocks/errors.ts` — standardized `ApiError` (`ErrorResponseDto`) builder `buildApiError(statusCode, error, message)` plus fault-injection helpers `buildServerErrorResponse(response, body?)` (`response.untyped(...)` 500) and `buildNetworkErrorResponse()` (`HttpResponse.error()`).
- `mocks/server.ts` — `msw/node` only (no `msw/browser`, no `public/mockServiceWorker.js`, no `instrumentation.ts` dev hook); exports `server = setupServer(...handlers)`, `MSW_LISTEN_OPTIONS = { onUnhandledRequest: "error" } as const`, `startMswServer`, `resetMswServer`, and `stopMswServer`.

## Lifecycle (`vitest.setup.ts`)

Vitest loads `vitest.setup.ts` once per worker via `setupFiles` in `vitest.config.mts`:

- `loadEnvConfig(process.cwd())` (`@next/env`) loads `.env.test` → `.env` while skipping `.env.local` under `NODE_ENV=test`.
- `beforeAll(startMswServer)` boots `server.listen({ onUnhandledRequest: "error" })` — any unintercepted `fetch` fails loudly instead of leaking to the real network.
- `afterEach(() => { cleanup(); resetMswServer(); })` unmounts React Testing Library trees (required when `globals: false`) and clears per-test `server.use(...)` overrides.
- `afterAll(stopMswServer)` closes Node interceptors cleanly.

## Deterministic Schema-Typed Handlers & Fixtures

- **Always author handlers through `nestHttp` or `bffHttp`** so paths, path/query params, HTTP status codes, and `ApiError` (`ErrorResponseDto`) payloads are checked by `tsc --noEmit` against `lib/api/schema.d.ts` and `BffPaths`.
- **Fixture builders (`mocks/fixtures/<domain>.ts`):** compose a frozen `baseX` literal with caller overrides (`export function buildAuthUser(overrides: Partial<AuthUserResponseDto> = {}): AuthUserResponseDto { return { ...baseAuthUser, ...overrides }; }`) with zero module-level mutable state.
- **Opt-in locally-seeded `@faker-js/faker` for bulk collections only:** hand-written deterministic defaults are the standard. `@faker-js/faker` is **not** installed at foundation and is reserved strictly for large bulk-collection builders (e.g., `buildVideoList(count, seed = 42)`); if introduced in a later phase, call `faker.seed(seed)` **immediately inside** that collection builder (never at module top level) so cursor changes never shift unrelated fixtures.
- **Reserve `.untyped` (`response.untyped(...)`, `buildServerErrorResponse(response)`, `nestHttp.untyped` / `bffHttp.untyped`) strictly for deliberate fault injection** (malformed JSON, network errors, or undocumented 5xx edge cases that intentionally violate the OpenAPI contract) and external non-OpenAPI targets (e.g. S3/MinIO presigned URLs).
- **Never hardcode `http://localhost:3000`:** `nestHttp` binds to `TEST_API_URL` (`process.env.API_URL || "http://nestjs-api:3000"`) so handlers never drift from `createNestClient()` and stay `jsdom`-safe.

```ts
import { buildApiError, buildServerErrorResponse } from "@/mocks/errors";
import { nestHttp } from "@/mocks/http";
import { server } from "@/mocks/server";

server.use(
  nestHttp.post("/auth/login", ({ response }) =>
    response(401).json(
      buildApiError(401, "INVALID_CREDENTIALS", "Invalid email or password"),
    ),
  ),
);

// Undocumented 500 fault injection on any typed route:
server.use(
  nestHttp.get("/", ({ response }) => buildServerErrorResponse(response)),
);
```

## 4-Step BFF Route Handler Integration Pattern (`app/api/**/__tests__/*.integration-spec.ts`)

1. **Import the HTTP method export directly** from the route module (`import { POST } from "@/app/api/auth/login/route"`), adding `// @vitest-environment node` at the top of the test file (since `vitest.config.mts` defaults to `jsdom`).
2. **Construct a `Request` or `NextRequest`** with URL, method, headers/cookies, and JSON body (plus `{ params: Promise.resolve({ ... }) }` when the route uses dynamic `RouteContext`).
3. **Let `msw/node` intercept** the `nestClient` `fetch` call to `env.API_URL` using baseline `mocks/handlers/*` or a per-test `server.use(nestHttp....)` override — never stub `globalThis.fetch` with `vi.fn()`.
4. **Assert on the returned `Response` / `NextResponse`**: status code, `Set-Cookie` / headers, and parsed JSON body (`ApiError` on failure, contract alias on success).
