> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Pages (`app/**/page.tsx`)

App Router pages are React Server Components (RSCs) by default, typed with Next.js 16's global `PageProps<"/...">` (`params` and `searchParams` are Promises). Keep pages thin — owning `Metadata`, route params, server fetching, and `<Suspense>` boundaries while delegating interactive UI to `"use client"` components in `components/<feature>/`.

## What to test

- **End-to-end route rendering & critical journeys** — navigating to the route on the production build (`http://localhost:3001`), verifying landmarks, headings, streamed `<Suspense>` content, form submission, and post-action navigation.
- **Sync page + feature integration** — when a synchronous page composes interactive feature components that talk to BFF Route Handlers, verifying the composed tree against MSW (`*.integration-spec.tsx`) or directly in Playwright.
- **Authentication & authorization redirects** — unauthenticated visitors redirected to `/login`; authenticated visitors seeing protected content.
- **`<Activity>` state preservation across navigation** — under `cacheComponents: true`, verifying transient dialogs/menus reset on return while intentional form drafts or playback positions behave as designed.

## Layer assignment

| Page characteristics | Unit (`*.spec.tsx`) | Page Integration (`*.integration-spec.tsx` + MSW) | Browser E2E (`tests/*.e2e-spec.ts`) |
| --- | --- | --- | --- |
| Sync RSC, static markup only (not a critical journey) | ❌ skip (framework rendering) | ❌ skip | ❌ skip |
| Sync RSC, thin wrapper around client feature component(s) | ❌ test client child directly (`artifacts/client-components.md`) | ✅ optional when verifying page-level composition + BFF MSW flow offline | ✅ when part of a critical user flow |
| `async` RSC (`async function Page`, `await params`, `await fetch`, `<Suspense>`, `"use cache"`) | ❌ Vitest cannot render `async` RSCs | ❌ Vitest cannot render `async` RSCs | ✅ mandatory — test loaded, empty, error, and streaming states |
| Protected page with server-side auth gate / redirect | ❌ skip | ❌ skip | ✅ test unauthenticated redirect + authenticated access |

## Setup pattern

### Playwright Browser E2E (`tests/auth.e2e-spec.ts`)

Use visibility-aware locators (`getByRole`, or `.filter({ visible: true })` on `getByLabel`) so routes preserved inside `<Activity mode="hidden">` never cause strict-mode collisions:

```ts
import { expect, test } from "@playwright/test";

test.describe("login page", () => {
  test("renders sign-in screen and navigates on valid credentials", async ({
    page,
  }) => {
    await page.goto("/login");

    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeVisible();

    await page
      .getByLabel("Email address")
      .filter({ visible: true })
      .fill("creator@example.com");
    await page
      .getByLabel("Password")
      .filter({ visible: true })
      .fill("StrongPass123!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.waitForURL("/");
    await expect(page).toHaveURL("/");
  });
});
```

### Sync Page Integration with Vitest + MSW (`app/<route>/__tests__/page.integration-spec.tsx`)

Only for **synchronous** `page.tsx` files (no `async function Page`) when testing multi-component composition + BFF `fetch` offline:

```tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/server";
import LoginPage from "@/app/login/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(),
}));

describe("LoginPage integration", () => {
  it("surfaces BFF authentication error in an accessible alert", async () => {
    server.use(
      http.post("http://localhost:3000/api/auth/login", () =>
        HttpResponse.json(
          {
            statusCode: 401,
            error: "INVALID_CREDENTIALS",
            message: "Invalid email or password.",
          },
          { status: 401 },
        ),
      ),
    );

    const user = userEvent.setup();
    render(<LoginPage />);

    await user.type(screen.getByLabelText(/email address/i), "u@example.com");
    await user.type(screen.getByLabelText(/password/i), "WrongPass123!");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid email or password/i,
    );
  });
});
```

## When to skip

- Static synchronous pages with no branching and no critical user journey (e.g., starter boilerplate).
- Unit tests (`*.spec.tsx`) on thin page wrappers that merely render `<main><FeatureForm /></main>` — unit-test `<FeatureForm />` directly instead.
- Any Vitest render attempt on an `async` Server Component — move directly to `tests/*.e2e-spec.ts` (and extract complex server data mappers into `lib/` for unit testing).

## Examples from project

- `app/page.tsx` (`Home`) — starter `create-next-app` synchronous RSC with static links and images. **Skip** unit tests; cover in Playwright once replaced by the Phase 07 StreamTube video grid/search home screen.
- `app/login/page.tsx` (`LoginPage`) — thin synchronous RSC exporting `metadata` and rendering `<LoginForm />`. **Skip** isolated page unit test (`LoginForm` owns unit tests in `components/auth/__tests__/login-form.spec.tsx`); cover full sign-in flow via `tests/auth.e2e-spec.ts` (and optional `app/login/__tests__/page.integration-spec.tsx` once wired to `/api/auth/login`).
