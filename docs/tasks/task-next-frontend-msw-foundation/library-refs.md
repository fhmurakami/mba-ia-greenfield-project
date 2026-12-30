---
libs:
  msw:
    version: "^2.15.0"
    context7_id: "/mswjs/mswjs.io"
    fetched_at: "2026-12-29T20:24:30-03:00"
  openapi-msw:
    version: "^2.1.1"
    context7_id: "/christoph-fricke/openapi-msw"
    fetched_at: "2026-12-29T20:24:30-03:00"
  openapi-fetch:
    version: "^0.17.0"
    context7_id: "/openapi-ts/openapi-typescript"
    fetched_at: "2026-12-29T20:24:30-03:00"
  vitest:
    version: "^4.1.12"
    context7_id: "/vitest-dev/vitest"
    fetched_at: "2026-12-29T21:05:00-03:00"
  "@testing-library/react":
    version: "^16.3.3"
    context7_id: "/testing-library/react-testing-library"
    fetched_at: "2026-12-29T21:05:00-03:00"
  "@testing-library/jest-dom":
    version: "^7.0.1"
    context7_id: "/testing-library/jest-dom"
    fetched_at: "2026-12-29T21:05:00-03:00"
  "@vitejs/plugin-react":
    version: "^5.2.0"
    context7_id: "/vitejs/vite-plugin-react"
    fetched_at: "2026-12-29T21:05:00-03:00"
sources_mtime:
  docs/decisions/technical-decisions-next-frontend-msw-foundation.md: "2026-12-29 20:23:09.372648008 -0300"
---

# Library References

### msw

_Installed version verified in `next-frontend/node_modules/msw/package.json`: `2.15.0` (`^2.15.0` in `package.json`). Cross-checked against `node_modules/msw/lib/node/index.d.mts` and `node_modules/msw/lib/core/sharedOptions.d.mts`._

- **Node Server Setup & Lifecycle (`msw/node`):**
  - Import `setupServer` (and `type SetupServerApi` / `type SetupServer`) from `"msw/node"`, and `http`, `HttpResponse`, `type RequestHandler` from `"msw"` (do **not** use MSW v3's `"msw/http"` subpath or `onUnhandledFrame` option, which do not exist in `msw@2.15.0`).
  - `SetupServer.listen(options?: PartialDeep<ListenOptions>)`: in `msw@2.15.0`, `ListenOptions` extends `SharedOptions` with `onUnhandledRequest?: 'bypass' | 'warn' | 'error' | UnhandledRequestCallback`. Use `{ onUnhandledRequest: "error" }` to fail fast on any unmocked HTTP request.
  - `server.resetHandlers(...nextHandlers)`: calling `server.resetHandlers()` with no arguments removes runtime overrides added via `server.use(...)` and restores the baseline handlers passed to `setupServer(...handlers)`.
  - `server.close()`: tears down Node interceptors (`@mswjs/interceptors`) after the test suite completes.
  - `server.boundary(callback)`: scopes `server.use(...)` mutations via Node `AsyncLocalStorage` when concurrent intra-file execution (`it.concurrent`) is explicitly opted into.
- **Responses & Network Fault Injection (`msw`):**
  - `HttpResponse.json(body, { status, headers })`: constructs a JSON `Response` with explicit HTTP status and headers.
  - `HttpResponse.error()`: aborts the intercepted `fetch` request with a network failure (`TypeError: Failed to fetch`), simulating DNS/socket/offline transport failures.
- **Relative URL Matching in `jsdom` vs `node`:**
  - In `msw@2.15.0` (`lib/core/utils/url/getAbsoluteUrl.mjs`), handlers registered with a leading-slash path (such as `baseUrl: "/api"`) resolve against `location.href` whenever `typeof location !== "undefined"` (e.g., `http://localhost:3000/api/...` in `jsdom`), while remaining origin-less in pure Node.

### openapi-msw

_Installed version verified in `next-frontend/node_modules/openapi-msw/package.json`: `2.1.1` (`^2.1.1` in `package.json`, `peerDependencies.msw: "^2.10.5 || ^3.0.0"`). Cross-checked against `node_modules/openapi-msw/dist/exports/main.d.ts`._

- **Schema-Bound Handler Factory (`createOpenApiHttp`):**
  ```ts
  import { createOpenApiHttp } from "openapi-msw";
  import type { paths } from "@/lib/api/schema";

  export const nestHttp = createOpenApiHttp<paths>({ baseUrl: TEST_API_URL });
  ```
  - `HttpOptions` accepts `{ baseUrl?: string }`, prepended to every OpenAPI path template (`{param}` is converted automatically to MSW's `:param` syntax).
  - Exports type utilities `OpenApiHttpHandlers`, `OpenApiHttpRequestHandler`, `AnyOpenApiHttpRequestHandler`, `ResponseResolver`, `ResponseResolverInfo`, `PathsFor`, `RequestBodyFor`, and `ResponseBodyFor`.
- **Typed Response Helper (`response`):**
  - Every resolver receives `{ request, params, cookies, response }`.
  - `response(statusCode).json(body)` enforces at compile time that `statusCode` is declared for that operation in `paths` and that `body` matches the OpenAPI schema for that status code (including `400`/`401`/`409`/`429` `ErrorResponseDto` responses).
  - `response(204).empty()` returns an empty body for `204 No Content` endpoints (such as `/auth/confirm-email`, `/auth/resend-confirmation`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`).
- **Untyped Escape Hatches for Fault Injection & External URLs:**
  - `response.untyped(HttpResponse.json(body, { status: 500 }))` (or returning `HttpResponse.error()`): bypasses OpenAPI status/schema constraints inside a typed route handler to test undocumented `5xx` or malformed upstream payloads.
  - `nestHttp.untyped` (or raw `http` from `"msw"`): exposes MSW's untyped `http` object for paths outside the OpenAPI spec (e.g., S3/MinIO presigned URLs). Note: `untyped` handlers do **not** inherit `createOpenApiHttp`'s `baseUrl`.

### openapi-fetch

_Installed version verified in `next-frontend/node_modules/openapi-fetch/package.json`: `0.17.0` (`^0.17.0` in `package.json`). Cross-checked against `node_modules/openapi-fetch/dist/index.d.mts` and `dist/index.mjs`._

- **Client Construction & `ClientOptions` (`createClient`):**
  ```ts
  import createClient, { type ClientOptions } from "openapi-fetch";
  ```
  - `ClientOptions` accepts:
    - `baseUrl?: string` — root URL prepended to all schema paths (trailing slashes stripped).
    - `fetch?: (input: Request) => Promise<Response>` — custom fetch implementation. Because `createClient` destructures `fetch: baseFetch = globalThis.fetch` eagerly at `createClient()` call time, module-level singletons (`bffClient`) must pass `fetch: (input) => globalThis.fetch(input)` so `msw/node`'s `server.listen()` patch on `globalThis.fetch` is always observed even when client modules are imported before `beforeAll`.
    - `Request?: typeof Request` — custom `Request` constructor used when `coreFetch` instantiates `new CustomRequest(url, requestInit)` prior to calling `fetch(request)`.
- **`jsdom` Relative `baseUrl: "/api"` Compatibility:**
  - `coreFetch` builds the URL string via `createFinalURL(schemaPath, { baseUrl, params, querySerializer, pathSerializer })` and immediately passes it to `new CustomRequest(url, requestInit)`.
  - In Node 25 + `jsdom`, `globalThis.Request` is Undici's `Request`, which rejects origin-less relative URLs (`new Request("/api/...")` throws `TypeError: Failed to parse URL from /api/...` / `ERR_INVALID_URL`). Resolving relative `/api` URLs lazily per request via a `ClientOptions.Request` wrapper against `window.location.origin` when `typeof window !== "undefined"` and `window.location?.origin` starts with `http://` or `https://` produces a valid absolute `Request` URL matching MSW's `location.href`-normalized `bffHttp` handler URL while remaining same-origin in real browsers. Pass `fetch: (input, init) => globalThis.fetch(input, init)` so `openapi-fetch`'s `requestInitExt` argument is preserved alongside MSW late binding.

### vitest, @vitejs/plugin-react, @testing-library/react & @testing-library/jest-dom

_Installed versions verified in `next-frontend/node_modules/*/package.json` inside `node:25.6.0-slim`: `vitest@4.1.12`, `@vitest/coverage-v8@4.1.12`, `@vitejs/plugin-react@5.2.0`, `vite@8.4.6` (`resolve.tsconfigPaths: true` built-in), `jsdom@29.1.1`, `@testing-library/react@16.3.3`, `@testing-library/jest-dom@7.0.1`, `@testing-library/user-event@14.6.15`, `@next/env@16.5.0`, `@types/node@25.9.13`._

- **Node 25 Engine Alignment:** `vitest@5` and `jsdom@31` restrict `engines.node` to `^22.12.0 || ^24.0.0 || >=26.0.0` (excluding odd Node 25), and `@testing-library/jest-dom@8` requires `vitest: ">=5 <6"`. `vitest@4.1.12` + `jsdom@29.1.1` + `@testing-library/jest-dom@7.0.1` + `@vitejs/plugin-react@5.2.0` (`vite: "^4.2.0 || ... || ^8.0.0"`) install cleanly on `node:25.6.0-slim` with zero `EBADENGINE` or `@babel/core` peer conflicts.
- **`passWithNoTests` & Coverage (`vitest/config`):** `passWithNoTests: true` allows `vitest run` (`npm test`) to load `setupFiles`, initialize `msw/node`, and exit `0` when zero test files exist at foundation; `coverage.provider: "v8"` pairs with `@vitest/coverage-v8`.
- **Setup File (`@testing-library/jest-dom/vitest` & `cleanup()`):** Import `"@testing-library/jest-dom/vitest"` to extend Vitest's `expect` and augment TypeScript matchers. Because `globals: false` is set in `vitest.config.mts`, `@testing-library/react` cannot see a global `afterEach` on `globalThis`, so `vitest.setup.ts` must explicitly invoke `cleanup()` inside `afterEach` before `resetMswServer()`.
