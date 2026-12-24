> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Route Handlers (`app/api/**/route.ts`)

App Router Route Handlers (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) form the BFF (Backend-for-Frontend) layer in `next-frontend`. Never place `route.ts` at the same route segment level as `page.tsx`, and always type dynamic segments with Next.js 16's global `RouteContext<"/api/...">` (`const { id } = await ctx.params`).

Per `next-frontend/AGENTS.md`, Route Handlers are tested **directly as functions** in Vitest with `msw/node` intercepting outbound requests to `nestjs-api`. **Never** hit a live `nestjs-api` container from Vitest, and **never** replace `globalThis.fetch` with `vi.fn()`.

## What to test

- **HTTP status codes & response payloads** across happy and failure branches (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `429`, `500`).
- **Outbound `nestjs-api` contract** — exact URL (`${API_URL}/...`), HTTP method, forwarded `Authorization` / headers, and JSON request body (typed against `lib/api/schema.d.ts`).
- **Cookie & session management** — reading incoming cookies (`await cookies()` from `next/headers` or `request.cookies`) and emitting `httpOnly` / `SameSite` `Set-Cookie` headers or cookie deletions on login, refresh, and logout.
- **Request validation short-circuiting** — rejecting malformed JSON or missing required fields with `400` **without** dispatching an upstream call to `nestjs-api`.
- **Standardized error passthrough/normalization** — preserving or mapping backend `ErrorResponseDto` (`{ statusCode, error, message }`) cleanly for client consumers.

## Layer assignment

| Route Handler shape | Unit (`*.spec.ts`) | BFF Integration (`app/api/**/__tests__/route.integration-spec.ts`) | Browser E2E (`tests/*.e2e-spec.ts`) |
| --- | --- | --- | --- |
| Pure helper extracted from handler (no `fetch`, no Next runtime) | ✅ test pure transformation branches | — | — |
| BFF proxy to `nestjs-api` (with or without cookies/headers) | ❌ never mock `fetch` with `vi.fn()` | ✅ mandatory — direct handler call + `msw/node` (`@vitest-environment node`) | Exercised via critical browser flows |
| Validation + `nestjs-api` call + cookie/payload shaping | ✅ optional for complex extracted pure mapper | ✅ mandatory — covers validation short-circuit, upstream contract, cookies, and error codes | Exercised via critical browser flows |

## Setup pattern

Add `// @vitest-environment node` at line 1 so native Node 25 Web `Request` / `Response` / `Headers.getSetCookie()` semantics match the Next.js server runtime:

`app/api/auth/login/__tests__/route.integration-spec.ts`:

```ts
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/server";
import type { components } from "@/lib/api/schema";
// import { POST } from "@/app/api/auth/login/route";

type ErrorResponseDto = components["schemas"]["ErrorResponseDto"];

const { cookiesSetMock, cookiesGetMock } = vi.hoisted(() => ({
  cookiesSetMock: vi.fn(),
  cookiesGetMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: cookiesGetMock,
    set: cookiesSetMock,
    delete: vi.fn(),
  })),
}));

const API_URL = process.env.API_URL ?? "http://nestjs-api:3000";

describe("POST /api/auth/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forwards credentials to nestjs-api and sets httpOnly auth cookies", async () => {
    server.use(
      http.post(`${API_URL}/auth/login`, async ({ request }) => {
        expect(await request.json()).toEqual({
          email: "creator@example.com",
          password: "StrongPassword123!",
        });
        return HttpResponse.json(
          { accessToken: "jwt-access", refreshToken: "jwt-refresh" },
          { status: 200 },
        );
      }),
    );

    const req = new NextRequest("http://localhost:3001/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "creator@example.com",
        password: "StrongPassword123!",
      }),
    });

    // const res = await POST(req);
    // expect(res.status).toBe(200);
    // expect(cookiesSetMock).toHaveBeenCalledWith(
    //   "access_token",
    //   "jwt-access",
    //   expect.objectContaining({ httpOnly: true }),
    // );
    expect(req.method).toBe("POST");
  });

  it("propagates standardized 401 ErrorResponseDto from nestjs-api", async () => {
    const backendError: ErrorResponseDto = {
      statusCode: 401,
      error: "INVALID_CREDENTIALS",
      message: "Invalid email or password",
    };

    server.use(
      http.post(`${API_URL}/auth/login`, () =>
        HttpResponse.json(backendError, { status: 401 }),
      ),
    );

    // const res = await POST(req);
    // expect(res.status).toBe(401);
    // expect(await res.json()).toEqual(backendError);
    expect(backendError.statusCode).toBe(401);
  });
});
```

### Dynamic Route Segment Context (`RouteContext<"/api/videos/[id]">`)

In Next.js 16, `ctx.params` is a `Promise` — always wrap `params` in `Promise.resolve(...)`:

```ts
// const res = await PATCH(req, { params: Promise.resolve({ id: "vid-42" }) });
```

## When to skip

- Never skip `*.integration-spec.ts` for BFF Route Handlers that call `nestjs-api`, mutate cookies, or normalize errors — this is the primary server-boundary contract in `next-frontend`.
- Skip separate `*.spec.ts` unit files on `route.ts` unless you extracted a complex pure transformation helper into its own function.

## Examples from project

- No `app/api/**/route.ts` files exist yet.
- Upcoming BFF endpoints (Phase 02 auth session cookie endpoints `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`; Phase 03+ video upload/management endpoints) **must** each include a colocated `app/api/<segment>/__tests__/route.integration-spec.ts` using `@vitest-environment node` and `mocks/server.ts`.
