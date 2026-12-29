---
trigger: glob
globs: "next-frontend/mocks/**, next-frontend/**/*.integration-spec.ts, next-frontend/**/*.integration-spec.tsx"
paths:
  - "next-frontend/mocks/**"
  - "next-frontend/**/*.integration-spec.ts"
  - "next-frontend/**/*.integration-spec.tsx"
description: "Schema-driven MSW (openapi-msw + msw/node) handler authoring and BFF/component integration test patterns"
---

# next-frontend — MSW Mocks & Integration Rules

These rules govern MSW handler authoring (`mocks/http.ts`, `mocks/handlers.ts`, `mocks/server.ts`, per-test `server.use(...)` overrides) and Vitest integration suites (`*.integration-spec.ts(x)`), per `next-frontend-openapi-typing/TD-05`.

## Shared MSW Layout (`next-frontend/mocks/`)

- `mocks/http.ts` — exports two schema-typed `openapi-msw` factories:
  - `nestHttp = createOpenApiHttp<paths>({ baseUrl: env.API_URL })` for upstream API mocks in BFF Route Handler / server tests.
  - `bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" })` for same-origin BFF mocks in Client Component integration tests.
- `mocks/handlers.ts` — deterministic baseline handlers (`nestHandlers`, `bffHandlers`, and combined `handlers`).
- `mocks/server.ts` — `export const server = setupServer(...handlers)` (`msw/node`), wired **once** in Vitest `setupFiles` (`listen({ onUnhandledRequest: "error" })` / `resetHandlers()` / `close()`).

## Deterministic Schema-Typed Handlers Only

- **Always author handlers through `nestHttp` or `bffHttp`** so paths, path/query params, HTTP status codes, and `ApiError` (`ErrorResponseDto`) payloads are checked by `tsc --noEmit` against `lib/api/schema.d.ts` and `BffPaths`.
- **Deterministic fixtures only:** write explicit fixture payloads — never use `faker` or randomized auto-generated mock data.
- **Reserve `.untyped` (`nestHttp.untyped` / `bffHttp.untyped`) strictly for deliberate fault injection** (malformed JSON, network errors, or undocumented 5xx edge cases that intentionally violate the OpenAPI contract).
- **Never hardcode `http://localhost:3000`:** `nestHttp` binds to `env.API_URL` (`@/lib/env`, loaded from `.env.test` in test runs) so handlers never drift from `createNestClient()`.

```ts
import { server } from "@/mocks/server";
import { nestHttp } from "@/mocks/http";

server.use(
  nestHttp.post("/auth/login", ({ response }) =>
    response(401).json({
      statusCode: 401,
      error: "INVALID_CREDENTIALS",
      message: "Invalid email or password",
    }),
  ),
);
```

## 4-Step BFF Route Handler Integration Pattern (`app/api/**/__tests__/*.integration-spec.ts`)

1. **Import the HTTP method export directly** from the route module (`import { POST } from "@/app/api/auth/login/route"`), adding `// @vitest-environment node` at the top of the test file if the global Vitest environment is `jsdom`.
2. **Construct a `Request` or `NextRequest`** with URL, method, headers/cookies, and JSON body (plus `{ params: Promise.resolve({ ... }) }` when the route uses dynamic `RouteContext`).
3. **Let `msw/node` intercept** the `nestClient` `fetch` call to `env.API_URL` using baseline `mocks/handlers.ts` or a per-test `server.use(nestHttp....)` override — never stub `globalThis.fetch` with `vi.fn()`.
4. **Assert on the returned `Response` / `NextResponse`**: status code, `Set-Cookie` / headers, and parsed JSON body (`ApiError` on failure, contract alias on success).
