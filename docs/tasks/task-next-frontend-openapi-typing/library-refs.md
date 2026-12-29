---
libs:
  "openapi-typescript":
    version: "^7.13.0"
    context7_id: "/openapi-ts/openapi-typescript"
    fetched_at: "2026-12-27T23:25:00-03:00"
  "openapi-fetch":
    version: "^0.17.0"
    context7_id: "/openapi-ts/openapi-typescript"
    fetched_at: "2026-12-27T23:25:00-03:00"
  "server-only":
    version: "latest"
    context7_id: "/vercel/next.js"
    fetched_at: "2026-12-27T23:25:00-03:00"
  "openapi-msw":
    version: "^2.1.0"
    context7_id: "/christoph-fricke/openapi-msw"
    fetched_at: "2026-12-27T23:25:00-03:00"
  "msw":
    version: "^2.10.5"
    context7_id: "/mswjs/mswjs.io"
    fetched_at: "2026-12-27T23:25:00-03:00"
sources_mtime:
  docs/decisions/technical-decisions-next-frontend-openapi-typing.md: "2026-12-27 23:23:51.617504844 -0300"
---

# Library References

### openapi-typescript

- **CLI usage (`7.13.0`):** `npx openapi-typescript ./openapi.json -o ./lib/api/schema.d.ts` generates zero-runtime TypeScript declarations (`paths`, `operations`, `components`) from a local OpenAPI 3.0/3.1 JSON or YAML file.
- **Type extraction:**
  ```ts
  import type { paths, components } from "./schema";

  type MyDto = components["schemas"]["MyDto"];
  type EndpointParams = paths["/my/endpoint"]["parameters"];
  type SuccessResponse =
    paths["/my/endpoint"]["get"]["responses"][200]["content"]["application/json"];
  ```
- **Recommendation:** Enable `noUncheckedIndexedAccess` in `tsconfig.json` if compatible with the project.

### openapi-fetch

- **Client initialization:** `createClient<paths>(options)` creates a strongly-typed wrapper around `globalThis.fetch` (or a custom `fetch` implementation).
  - Options: `baseUrl`, `fetch`, `querySerializer`, `bodySerializer`, `pathSerializer`, plus any standard `RequestInit` option (`headers`, `cache`, `signal`, etc.).
  - Supports both upstream OpenAPI `paths` (`createClient<paths>({ baseUrl: env.API_URL })`) and derived `BffPaths` (`createClient<BffPaths>({ baseUrl: "/api" })`).
- **Response tuple:** Methods (`client.GET(...)`, `client.POST(...)`, etc.) return `{ data, error, response }` discriminated by HTTP status code without throwing on 4xx/5xx responses.
- **Middleware API:** `client.use(middleware)` / `client.eject(middleware)` where `Middleware` implements optional `onRequest({ request, schemaPath, params, id, options })`, `onResponse({ request, response, ... })`, and `onError({ error, ... })`.
  - `onRequest` runs in registration order (may return modified `Request`, short-circuit `Response`, or `undefined`).
  - `onResponse` runs in reverse order (may return modified `Response` or `undefined`).
  - `onError` handles `fetch`-thrown errors (`TypeError` / `DOMException`).

### server-only

- **Purpose (Next.js App Router):** Adding `import "server-only";` at the top of a server module (such as `lib/api/nest-client.ts`) causes a **compile-time build error** if any Client Component (`"use client"`) directly or transitively imports that module.
- **Usage:**
  ```ts
  import "server-only";
  ```
- **Scope in this task:** Protects `nestClient` (and server-side helpers reading `env.API_URL` or `cookies()`) so browser bundles can only import `lib/api/bff-client.ts` (`baseUrl: "/api"`) and compile-time `export type` aliases from `lib/api/contracts.ts`.

### openapi-msw

- **Factory:** `createOpenApiHttp<paths>({ baseUrl?: string })` creates an MSW request-handler builder typed against `openapi-typescript` `paths` (or derived `BffPaths`), prepending `baseUrl` and converting OpenAPI `{param}` syntax to MSW `:param` notation.
- **Typed responses:**
  ```ts
  import { createOpenApiHttp } from "openapi-msw";
  import { HttpResponse } from "msw";
  import type { paths } from "./schema";

  const http = createOpenApiHttp<paths>({ baseUrl: "/api" });

  // JSON response validated against OpenAPI status schema
  http.get("/users/{id}", ({ params, response }) =>
    response(200).json({ id: params.id, name: "Alice" }),
  );

  // 204 empty response
  http.delete("/users/{id}", ({ response }) => response(204).empty());

  // Wildcard status code
  http.get("/risky", ({ response }) =>
    response("5XX").json({ error: "Service unavailable" }, { status: 503 }),
  );

  // Untyped fallback for fault injection / status codes absent from OpenAPI
  http.get("/unknown", ({ response }) =>
    response.untyped(HttpResponse.json({ message: "Error" }, { status: 500 })),
  );
  ```
- **MSW integration:** Pass handlers directly to `setupServer(...handlers)` from `msw/node` and override per-test with `server.use(...)`.

### msw

- **Node/Vitest lifecycle (`msw/node`):**
  ```ts
  import { setupServer } from "msw/node";
  import { beforeAll, afterEach, afterAll } from "vitest";

  export const server = setupServer(...handlers);

  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  ```
- **Version alignment note (MSW v2 vs v3):** In MSW v2 (`^2.10.5`), `server.listen({ onUnhandledRequest: "error" })` is used; MSW v3 renames `onUnhandledRequest` to `onUnhandledFrame`. Align `msw` version with `openapi-msw`'s peer dependency during Frente 3 test bootstrap.
