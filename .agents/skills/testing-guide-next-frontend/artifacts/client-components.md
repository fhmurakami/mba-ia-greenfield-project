> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Client Components (files with `"use client"` directive)

Client Components sit at the narrowest interactive leaf or form boundary needing `useState`, `useReducer`, lifecycle hooks, browser APIs, or event handlers. Per `next-frontend/AGENTS.md`, feature forms accept typed data/callback props (e.g., `LoginFormValues`, `LoginFormProps`) so validation and interaction states stay decoupled from HTTP transport, or orchestrate BFF calls at the container leaf.

## What to test

- **Validation & state branches** — required/format errors, field-level error clearing on edit, conditional sections, open/close toggles, and `loading` / `disabled` submission locks.
- **User interactions via `@testing-library/user-event`** — typing, keyboard submission (`Enter`), button clicks, focus management, and callback arguments (e.g., email trimming before `onSubmit`).
- **Accessible semantics (a11y)** — `FormLabel` association (`getByLabelText`), `aria-invalid="true"`, `aria-describedby`, error announcements via `role="alert"`, and `aria-busy` during async submission. Never assert Tailwind class strings.
- **BFF / API integration & `ErrorResponseDto` display** — when a Client Component (or its container wrapper) calls `fetch("/api/...")`, verifying happy-path navigation and standardized backend error rendering (`string | string[]` messages) via MSW.
- **`<Activity>` cleanup** — when a component manages transient overlays (dropdowns, dialogs) or `<video>` playback, verifying `useEffect`/`useLayoutEffect` cleanup pauses media or closes transient popups on unmount/hide.

## Layer assignment

| Client Component shape | Unit (`*.spec.tsx`) | Component Integration (`*.integration-spec.tsx` + MSW) | Browser E2E (`tests/*.e2e-spec.ts`) |
| --- | --- | --- | --- |
| Stateful/interactive, decoupled via callback props (no `fetch`) | ✅ RTL + `userEvent` + callback spy (`vi.fn()`) | — | Covered via critical page flow |
| Stateful/interactive, directly calls `fetch` (BFF / API) | — (do not stub `global.fetch` with `vi.fn()`) | ✅ RTL + `userEvent` + MSW (`server.use(...)`) | Covered via critical page flow |
| Complex local branching AND direct `fetch` orchestration | ✅ extract pure validator/helper or callback view (`*.spec.ts(x)`) | ✅ test transport + `ErrorResponseDto` states with MSW | Covered via critical page flow |
| Stateless wrapper marked `"use client"` with zero branching | ❌ skip | ❌ skip | Covered via consumers |

## Setup pattern

### Unit test for callback-decoupled Client Component (`components/auth/__tests__/login-form.spec.tsx`)

Render **real** `components/ui/*` primitives (`Card`, `BrandLogo`, `FormLabel`, `TextField`, `Button`, `AuthFooter`) — never mock owned primitives:

```tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "@/components/auth/login-form";

describe("LoginForm", () => {
  it("announces accessible field errors and blocks submit when fields are empty", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();

    render(<LoginForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(screen.getByLabelText(/email address/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText(/password/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("clears the email error when the user edits the email field", async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(screen.getByText(/email address is required/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), "creator@test.com");
    expect(
      screen.queryByText(/email address is required/i),
    ).not.toBeInTheDocument();
  });

  it("trims email, disables inputs while submitting, and calls onSubmit", async () => {
    let resolveSubmit!: () => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        }),
    );
    const user = userEvent.setup();

    render(<LoginForm onSubmit={onSubmit} />);
    await user.type(
      screen.getByLabelText(/email address/i),
      "  creator@example.com  ",
    );
    await user.type(screen.getByLabelText(/password/i), "Secret123!");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      email: "creator@example.com",
      password: "Secret123!",
    });
    expect(screen.getByRole("button", { name: /sign in/i })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(screen.getByLabelText(/email address/i)).toBeDisabled();

    resolveSubmit();
    await waitFor(() => {
      expect(screen.getByLabelText(/email address/i)).not.toBeDisabled();
    });
  });
});
```

### Component Integration test with MSW + `next/navigation` (`components/<feature>/__tests__/<name>.integration-spec.tsx`)

When a Client Component calls a BFF endpoint and navigates via `useRouter()`:

```tsx
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/server";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(),
}));
```

## When to skip

- Client Components with zero state, zero conditionals, and zero event handlers (pure pass-through wrappers around third-party primitives).
- Asserting visual styling classes (`bg-card`, `rounded-2`, `text-h1`) — visual parity belongs to Figma review and Playwright.

## Examples from project

- `components/auth/login-form.tsx` (`LoginForm`, `"use client"`) — owns `validateLoginForm` (required email, `EMAIL_PATTERN`, required password), error clearing on `onChange`, `isSubmitting` loading/disabled locking, and `onSubmit({ email: email.trim(), password })`. **Requires** `components/auth/__tests__/login-form.spec.tsx` (unit) plus `*.integration-spec.tsx` (MSW) once wired to `/api/auth/login`.
