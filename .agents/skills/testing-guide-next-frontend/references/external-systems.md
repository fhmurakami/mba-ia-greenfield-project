> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# External System Strategy

`next-frontend` interacts with external systems over HTTP and browser platform APIs. Every test layer follows the strategies mandated by `next-frontend/AGENTS.md`: Vitest runs **completely offline** inside the `next-frontend` container, while Playwright runs on the **host** against `http://localhost:3001`.

| External system | Vitest strategy (container) | Playwright strategy (host vs `:3001`) | Why |
| --- | --- | --- | --- |
| **NestJS API (`nestjs-api`)** | **Fake via MSW (`msw/node`)** intercepting `fetch`, typed against `lib/api/schema.d.ts` (`ErrorResponseDto`). **Zero** real network calls. | **Real running app** talking to the wired `nestjs-api` stack (use `page.route(...)` only for isolated UI error-state checks that cannot be reproduced safely against the live backend, preferring Vitest + MSW first). | Keeps Vitest fast, deterministic, and runnable offline without booting `db`, `mailpit`, or `nestjs-api`, while Playwright proves real browser-to-server wiring. |
| **Object Storage (S3 / MinIO)** | **Fake via MSW** — intercept presigned upload/download/stream URLs (`NEXT_PUBLIC_STORAGE_URL`) or mock any direct SDK module boundary with `vi.mock`. Use small in-memory `File`/`Blob` payloads. | **Real local adapter or MinIO container** when testing end-to-end upload/streaming flows; otherwise fixture media URLs in `public/` or tiny test fixtures. | Avoids multi-GB video I/O, network flakiness, and cloud storage coupling during automated tests. |
| **Future third-party HTTP APIs** | **Fake via MSW (`msw/node`)**. | **Fake via Playwright `page.route(...)`** (browser fetches) when unsafe/rate-limited to hit live. | Avoids rate limits, external costs, and network flakiness. |
| **Browser cookies, `localStorage` & Media APIs** | `jsdom` provides Web Storage and DOM cookies; mock `next/headers` (`cookies()`, `headers()`) in Route Handler / Server Action tests; spy on `HTMLMediaElement.prototype.pause` / `play` (`jsdom` has no media decoder). | **Real Chromium/Firefox/WebKit** cookies, storage, and media lifecycle; reuse authenticated state via Playwright `storageState` (`tests/auth.setup.ts`). | Real `httpOnly` cookie round-trips and `<Activity>` DOM preservation require a real browser engine. |
| **PostgreSQL, Queue, FFmpeg Worker, Mailpit SMTP** | **Not accessed by `next-frontend`** — owned exclusively by `nestjs-project`. | Exercised only indirectly behind `nestjs-api` during full-stack journeys. | Respect monorepo service boundaries (`docs/diagrams/software-arch.mermaid`). |

---

## MSW (`msw/node`) Architecture & Contract Typing

Per `next-frontend/AGENTS.md`, shared MSW files live at the `next-frontend/` root and are typed directly against the OpenAPI-generated `lib/api/schema.d.ts` (never handwrite duplicate DTOs):

```
next-frontend/
├── mocks/
│   ├── handlers.ts   # Default handlers per NestJS endpoint, typed via lib/api/schema.d.ts
│   └── server.ts     # setupServer(...handlers) — wired once in vitest.setup.ts
├── vitest.config.mts
└── vitest.setup.ts
```

### `mocks/handlers.ts` (template)

Read the base URL from the same environment variable the code under test uses (`API_URL` for server-side BFF calls; `NEXT_PUBLIC_API_URL` for direct browser calls) so handlers never drift from runtime config:

```ts
import { http, HttpResponse } from "msw";
import type { components, operations } from "@/lib/api/schema";

type ErrorResponseDto = components["schemas"]["ErrorResponseDto"];
type LoginResponse =
  operations["AuthController_login"]["responses"][200]["content"]["application/json"];

export const TEST_API_URL = process.env.API_URL ?? "http://nestjs-api:3000";

export const handlers = [
  http.post(`${TEST_API_URL}/auth/login`, () => {
    const payload: LoginResponse = {
      accessToken: "test-access-token",
    };
    return HttpResponse.json(payload, { status: 200 });
  }),
];

export function buildApiError(
  statusCode: number,
  error: string,
  message: string | string[],
): ErrorResponseDto {
  return { statusCode, error, message };
}
```

> **Note:** Adjust `operations[...]` operation IDs to match the exact keys generated in `lib/api/schema.d.ts` after running `npm run api:types`.

### `mocks/server.ts` (template)

```ts
import { setupServer } from "msw/node";
import { handlers } from "./handlers";

export const server = setupServer(...handlers);
```

### `vitest.setup.ts` (template)

Wire `server` **once** globally with `onUnhandledRequest: "error"` and `@next/env` so `.env*` files load identically to Next.js (`.env.local` is automatically skipped when `NODE_ENV=test`):

```ts
import "@testing-library/jest-dom/vitest";
import { loadEnvConfig } from "@next/env";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./mocks/server";

loadEnvConfig(process.cwd());

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

`onUnhandledRequest: "error"` is mandatory: any unmocked `fetch` fails the test immediately instead of leaking out to the network. Override default responses per test with `server.use(...)`; `afterEach(() => server.resetHandlers())` restores clean defaults automatically.

---

## Host vs. Container Networking Reminder

Per `next-frontend/AGENTS.md`:

- **Browser-inlined URLs (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_STORAGE_URL`):** Resolve in the host browser (`http://localhost:3000` for `nestjs-api`), **never** Docker service names (`http://nestjs-api:3000`).
- **Server-only URLs (`API_URL`):** Resolve inside the `next-frontend` container (`http://nestjs-api:3000` once Compose stacks share a network — inside the container, `localhost:3000` points to `next-frontend` itself, not `nestjs-api`).
- **Playwright (`baseURL`):** Runs on the host machine against published port **`http://localhost:3001`** (`compose.yaml` maps `"3001:3000"`). Never point Playwright on the host at `:3000` (which belongs to `nestjs-api`).
