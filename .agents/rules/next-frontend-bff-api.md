---
trigger: glob
globs: "next-frontend/app/api/**/route.ts, next-frontend/lib/api/**/*.ts"
paths:
  - "next-frontend/app/api/**/route.ts"
  - "next-frontend/lib/api/**/*.ts"
description: "BFF Route Handlers, OpenAPI contract barrel, BffPaths map, and server/client HTTP client isolation"
---

# next-frontend — BFF & OpenAPI Contract Rules

These rules govern the BFF (Backend-for-Frontend) Route Handlers (`app/api/**/route.ts`) and the OpenAPI contract/client modules (`lib/api/**`), anchored on `docs/decisions/technical-decisions-next-frontend-openapi-typing.md` (`TD-01`..`TD-05`).

## File Map

| File | Role | Edit by hand? |
| --- | --- | --- |
| `next-frontend/openapi.json` | Git-ignored local copy synced from the upstream OpenAPI spec inside the container bind mount (not committed to avoid duplicating the spec). | **No** — refreshed on demand via `bash scripts/sync-openapi.sh` on the host. |
| `next-frontend/lib/api/schema.d.ts` | Generated `paths`, `operations`, and `components` declarations emitted by `openapi-typescript`. | **Never.** Regenerate inside container via `npm run api:types`. |
| `next-frontend/lib/api/contracts.ts` | Single zero-runtime (`export type`) domain contract barrel (`ApiError` + DTO/response aliases). **Only module outside `mocks/` authorized to import directly from `./schema`.** | Yes — append named aliases as endpoints are wired. |
| `next-frontend/lib/api/bff-schema.ts` | Derived `BffPaths` map (`BffPassthroughPath`, `BffWithAdaptedResponse`, `BffWithoutRequestBody`) for implemented `/api/*` Route Handlers. | Yes — register each `app/api/**/route.ts` endpoint here. |
| `next-frontend/lib/api/nest-client.ts` | `server-only` typed `openapi-fetch` client (`baseUrl: env.API_URL`) for BFF Route Handlers, Server Actions, and RSCs. | Yes — sparingly (auth helpers, headers, middleware). |
| `next-frontend/lib/api/bff-client.ts` | Browser-safe typed `openapi-fetch` client (`baseUrl: "/api"`) over `BffPaths` for Client Components and client hooks. | Yes — sparingly. |

## Developer Workflow When Upstream OpenAPI Changes

1. Sync the upstream OpenAPI spec into the git-ignored local copy on the host:
   `bash scripts/sync-openapi.sh`
2. Regenerate `lib/api/schema.d.ts` inside `next-frontend`:
   `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run api:types`
3. Type-check consumers inside `next-frontend`:
   `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck`
4. Commit `next-frontend/lib/api/schema.d.ts` (`next-frontend/openapi.json` is git-ignored).

CI guard: `.github/workflows/openapi-freshness.yml` runs `bash scripts/sync-openapi.sh` + `npm run api:check` and fails on any `git diff --exit-code next-frontend/lib/api/schema.d.ts` drift.

## Consumption Patterns

### BFF Route Handler (`app/api/**/route.ts`)

```ts
import { NextResponse } from "next/server";

import type { ApiError, AuthUserResponseDto } from "@/lib/api/contracts";
import { getAuthenticatedNestClient } from "@/lib/api/nest-client";

export async function GET(_request: Request) {
  const client = await getAuthenticatedNestClient();
  const { data, error, response } = await client.GET("/auth/me");

  if (error) {
    return NextResponse.json<ApiError>(error, { status: response.status });
  }

  return NextResponse.json<AuthUserResponseDto>(data, { status: 200 });
}
```

- Always `await` dynamic route `params` via Next.js 16.5 `RouteContext<"/api/...">` (`const { id } = await context.params;`).
- Use `getPublicNestClient()` when no request cookies are read (including `"use cache"` RSC helpers — plain `"use cache"` cannot call `cookies()`), and `getAuthenticatedNestClient()` in Route Handlers, dynamic RSCs behind `<Suspense>`, Server Actions, or `"use cache: private"`.
- Narrow `{ data, error, response }` via `if (error)` and preserve standardized `ApiError` (`components["schemas"]["ErrorResponseDto"]`: `{ statusCode, error, message }`, with `UPPER_SNAKE_CASE` `error` codes and `string | string[]` `message`) status codes when proxying errors.

### Contract Aliases (`lib/api/contracts.ts`) & `BffPaths` (`lib/api/bff-schema.ts`)

- **Pass-through alias:** exports an upstream schema/response shape directly (`export type AuthUserResponseDto = components["schemas"]["AuthUserResponseDto"];`) and maps the BFF route via `BffPassthroughPath<"/auth/me">`.
- **Reshape alias:** when a Route Handler transforms the payload (for example, stripping `access_token` / `refresh_token` into `httpOnly` cookies), define a named alias in `contracts.ts` (`Pick<...>`, `Omit<...>`, or composed object) and register the reshaped operation in `BffPaths` via `BffWithAdaptedResponse` / `BffWithoutRequestBody`.

## Forbidden Patterns

- **No hand-duplicated upstream DTO interfaces.** Derive wire shapes from `lib/api/schema.d.ts` through `lib/api/contracts.ts`.
- **No direct `@/lib/api/schema` or raw `paths`/`operations`/`components` imports in `app/**`, `components/**`, or `hooks/**`** (enforced by ESLint `no-restricted-imports`).
- **No raw `fetch(env.API_URL + ...)`** when an endpoint is covered by `paths`, and **no browser → upstream API calls** (`@/lib/api/nest-client` starts with `import "server-only"` and is restricted from `components/**` and `hooks/**`).
