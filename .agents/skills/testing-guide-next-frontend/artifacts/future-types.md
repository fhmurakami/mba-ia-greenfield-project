> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Future Artifact Types

Proactive testing recipes for Next.js 16.5 / React 19.3 artifact types **not yet present** in `next-frontend/`. When any type below becomes a recurring pattern in the codebase, promote it into its own dedicated `artifacts/<type>.md` file and add a row to `§4` in `SKILL.md`.

## What to test

- **Proxy (`proxy.ts` — replaces deprecated `middleware.ts` in Next.js 16):** Auth cookie presence redirects, public vs protected route matching, header forwarding, and ensuring `config.matcher` excludes `_next/static`, `_next/image`, `api`, and static assets.
- **Server Actions (`"use server"` functions):** Input validation, independent server-side auth verification (never rely solely on `proxy.ts`), `nestjs-api` `fetch` contract via MSW, `revalidatePath` / `revalidateTag` / `cacheTag` invalidation, and `ErrorResponseDto` return states.
- **Segment boundaries (`error.tsx`, `loading.tsx`, `not-found.tsx`):** `error.tsx` (`"use client"`) recovery button (`reset()`) and error-code messaging branches; `<Suspense>` `loading.tsx` → content transitions and `not-found.tsx` 404 flows when user-critical.
- **Dynamic `generateMetadata` & Caching (`"use cache"`):** Critical SEO/Open Graph tags on public video/channel pages (`generateMetadata`) and cache-invalidation flows in Playwright.

## Layer assignment

| Future artifact type | Unit (`*.spec.ts(x)`) | Integration (`*.integration-spec.ts` + MSW) | Browser E2E (`tests/*.e2e-spec.ts`) |
| --- | --- | --- | --- |
| `proxy.ts` (`export function proxy(req: NextRequest)`) | ✅ direct call with `NextRequest` (`@vitest-environment node`) | — | ✅ verify real `config.matcher` & browser redirect without blocking static assets |
| Server Actions (`"use server"`) | — | ✅ call action directly with MSW + mocked `next/headers` / `next/cache` / `redirect` | ✅ full form submission journey |
| `app/**/error.tsx` (`"use client"`) | ✅ when branching on error type or custom `reset()` recovery | — | Optional for critical failure recovery |
| `app/**/loading.tsx` & `not-found.tsx` | ❌ skip static markup | ❌ skip | ✅ only when streaming transition or 404 UX is part of acceptance criteria |
| `generateMetadata` / static `metadata` | ❌ skip | ❌ skip | ✅ only when OG/title tags on public video/channel pages are contract-critical |
| Parallel (`@slot`) & Intercepting (`(.)segment`) routes | ❌ skip | ❌ skip | ✅ Playwright navigation & modal URL contract |

## Setup pattern

### 1. Next.js 16 `proxy.ts` (`__tests__/proxy.spec.ts`)

> **Next.js 16 rule:** `middleware.ts` is deprecated and renamed to `proxy.ts` at the `next-frontend/` root. Never export `runtime` under `cacheComponents: true`.

```ts
// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
// import { proxy } from "@/proxy";

describe("proxy.ts auth routing", () => {
  it("redirects anonymous requests for /studio to /login", async () => {
    const req = new NextRequest("http://localhost:3001/studio/videos");
    // const res = await proxy(req);
    // expect(res.status).toBe(307);
    // expect(res.headers.get("location")).toBe("http://localhost:3001/login");
    expect(req.nextUrl.pathname).toBe("/studio/videos");
  });
});
```

### 2. Server Actions (`app/<feature>/__tests__/actions.integration-spec.ts`)

Mock `next/headers`, `next/cache`, and `next/navigation`'s `redirect` (which throws an internal Next.js signal if unmocked), while letting MSW validate the `nestjs-api` HTTP contract:

```ts
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/server";

const { redirectMock, revalidateTagMock, cookiesGetMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
  revalidateTagMock: vi.fn(),
  cookiesGetMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: revalidateTagMock,
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: cookiesGetMock })),
}));

describe("Server Action with MSW", () => {
  beforeEach(() => vi.clearAllMocks());

  it("verifies auth cookie, posts to nestjs-api, and revalidates cache", async () => {
    cookiesGetMock.mockReturnValue({ value: "jwt-token" });
    server.use(
      http.patch("http://nestjs-api:3000/channels/me", () =>
        HttpResponse.json({ id: "ch-1", name: "My Channel" }),
      ),
    );
    // const result = await updateChannelAction(formData);
    // expect(result).toEqual({ ok: true });
    expect(cookiesGetMock).toBeDefined();
  });
});
```

## When to skip

- Static `loading.tsx` skeletons, static `not-found.tsx` screens, and static `export const metadata` objects — Next.js owns their invocation; unit-testing static JSX is a mirror test.
- Configuration files (`next.config.ts`, `postcss` / `@tailwindcss/turbopack`, `next/font` setup) — verified by `npm run build` inside the container, not Vitest.

## Examples from project

- None of `proxy.ts`, Server Actions, `error.tsx`, `loading.tsx`, or `not-found.tsx` exist in `next-frontend/` yet.
- Expected introduction points:
  - `proxy.ts` — Phase 02/04 route protection for authenticated channel studio and account settings routes.
  - `loading.tsx` / `<Suspense>` streaming & `generateMetadata` — Phases 04–07 public channel, video watch, and home pages under `cacheComponents: true`.
