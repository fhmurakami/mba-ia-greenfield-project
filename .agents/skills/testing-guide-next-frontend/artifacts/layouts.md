> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Layouts (`app/**/layout.tsx`)

App Router layouts wrap route segments with persistent chrome, font variables, and providers, typed via Next.js 16's global `LayoutProps<"/...">`. Like pages, layouts are Server Components by default.

## What to test

- **Route-group auth gates** — segment layouts (e.g., `app/(studio)/layout.tsx`) that verify session state and redirect unauthenticated users.
- **Conditional navigation chrome** — layouts rendering authenticated avatar/upload controls vs anonymous "Sign in" actions, or persistent sidebar/header landmarks across client navigations.
- **Contract-critical metadata** — title templates or Open Graph tags when SEO/preview behavior is a product requirement.

## Layer assignment

| Layout characteristics | Unit (`*.spec.tsx`) | Integration (`*.integration-spec.tsx`) | Browser E2E (`tests/*.e2e-spec.ts`) |
| --- | --- | --- | --- |
| Static shell (loads `next/font`, sets `<html>`/`<body>` classes, renders `{children}`) | ❌ skip (framework behavior) | ❌ skip | ❌ skip (exercised incidentally by every E2E test) |
| Sync layout composing an interactive client navbar/sidebar | ❌ test the client navbar/sidebar directly (`artifacts/client-components.md`) | ✅ optional on the extracted client chrome with MSW | ✅ verify persistent chrome across route transitions |
| `async` layout reading `await cookies()` / session or redirecting | ❌ Vitest cannot render `async` RSCs | ❌ Vitest cannot render `async` RSCs | ✅ test both unauthenticated redirect and authenticated shell |

## Setup pattern

`tests/studio-access.e2e-spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test.describe("channel studio layout guard", () => {
  test("redirects anonymous visitors to /login", async ({ page }) => {
    await page.goto("/studio/videos");
    await page.waitForURL(/\/login/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeVisible();
  });

  test("renders studio navigation for authenticated creators", async ({
    page,
  }) => {
    // Uses storageState produced by tests/auth.setup.ts
    await page.goto("/studio/videos");
    await expect(
      page.getByRole("navigation", { name: /studio/i }),
    ).toBeVisible();
  });
});
```

## When to skip

- Root or segment layouts that only load `next/font/google`, apply `globals.css` / `cn(...)` body classes, and render `{children}` with zero conditional logic.
- Vitest tests for `RootLayout` (`<html>` and `<body>` elements collide with Testing Library's default `document.body` container and only test React/Next rendering).

## Examples from project

- `app/layout.tsx` (`RootLayout`, typed with `LayoutProps<"/">`) — configures `Inter` and `Geist_Mono`, exports static `metadata`, and renders `<html lang="en"><body>{children}</body></html>`. **Skip** isolated tests; exercised automatically by all Playwright suites.
- Future `app/(authenticated)/layout.tsx` or global app-shell layout with header/search/sidebar (Phases 04–07) — test interactive client header/search components in Vitest (`artifacts/client-components.md`) and verify auth redirects + navigation persistence in `tests/*.e2e-spec.ts`.
