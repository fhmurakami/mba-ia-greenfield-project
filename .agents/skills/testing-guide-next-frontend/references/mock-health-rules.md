> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Mock Health Rules

This reference translates the universal mock-boundary rule — *mock across architecturally significant boundaries, not within* — into concrete Vitest rules for `next-frontend`.

## Boundary Table: What to Mock vs. Keep Real

### Mock at the boundary

| Boundary | Sanctioned fake / mock | Why |
| --- | --- | --- |
| `fetch` to `nestjs-api` or Object Storage | **MSW (`msw/node`)** via `server.use(...)` | Captures and validates the full HTTP contract (URL, method, headers, body, status, `ErrorResponseDto`) offline. |
| `next/navigation` hooks (`useRouter`, `usePathname`, `useSearchParams`, `useParams`) | `vi.mock("next/navigation", ...)` with `vi.hoisted(...)` spies | App Router navigation hooks have no runtime context inside Vitest/`jsdom` and throw unless mocked. |
| `next/navigation` control-flow helpers (`redirect`, `notFound`) | Partial `vi.mock("next/navigation", ...)` overriding `redirect` / `notFound` | They throw internal Next.js control-flow errors in production; mocking lets Server Action / RSC helpers assert redirect targets cleanly. |
| `next/headers` (`cookies()`, `headers()`) & `next/cache` (`revalidatePath`, `revalidateTag`, `cacheTag`) | `vi.mock("next/headers", ...)` / `vi.mock("next/cache", ...)` | Async request-scoped APIs (`await cookies()`) throw `called outside a request scope` in standalone Vitest invocations. |
| Callback props on decoupled Client Components (e.g., `onSubmit` on `<LoginForm />`) | `vi.fn()` passed via props | `<LoginForm onSubmit={onSubmitMock} />` is explicitly designed around typed callback props to decouple UI validation from HTTP transport. |
| External side-effect SDKs (analytics, telemetry) | `vi.mock` / `vi.fn()` at module boundary | Irreversible external side effects with no return-value contract. |
| Missing `jsdom` browser APIs (`hasPointerCapture`, `ResizeObserver`, `IntersectionObserver`, `HTMLMediaElement.prototype.pause`) | Polyfill in `vitest.setup.ts` or `vi.spyOn` | Compensates for `jsdom` gaps (required by Radix overlays and `<video>` `<Activity>` cleanup), not an application mock. |

### Keep real — NEVER mock these

| Collaborator | Why it must stay real |
| --- | --- |
| Owned UI primitives (`components/ui/*`: `Button`, `TextField`, `FormLabel`, `Card`, `BrandLogo`, `AuthFooter`) | Rendering real primitives inside form/page tests proves label association (`htmlFor` + `id`), `aria-invalid`, `role="alert"`, `disabled`, and `Slot` (`asChild`) composition actually work together. |
| Owned SVG icons (`components/icons/*`) | Pure stateless `<svg>` components; mocking adds noise and hides broken prop spreading. |
| `cn()` in `lib/utils.ts` (`createCn` from `"cn/config"`) | Configured library with custom `@theme inline` token groups (`text`, `radius`, `spacing`, `shadow`, `font-weight`). Mocking hides class-merge regressions. |
| `cva` (`class-variance-authority`) & unified `radix-ui` (`Slot`, `Dialog`, `DropdownMenu`, …) | Configured libraries whose accessibility attributes, focus management, and keyboard semantics are part of your component contract. |
| `next/link` (`<Link>`) & `next/image` (`<Image>`) | Render real `<a>` and `<img>` elements in `jsdom` so tests verify real `href`, `alt`, `aria-label`, and decorative `aria-hidden="true"` attributes. |
| Generated OpenAPI types (`lib/api/schema.d.ts`) | Compile-time contract consumed by both production code and `mocks/handlers.ts`. |

---

## Vitest Mocking Idioms (`vi.hoisted` + `globals: false`)

`vitest.config.mts` uses explicit imports (`import { describe, it, expect, vi } from "vitest"`). Because `vi.mock(...)` calls are hoisted above top-level `const` declarations, always create shared spies inside `vi.hoisted(...)`:

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pushMock, cookiesGetMock, cookiesSetMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  cookiesGetMock: vi.fn(),
  cookiesSetMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: cookiesGetMock,
    set: cookiesSetMock,
    delete: vi.fn(),
  })),
}));
```

Reset mock history in `beforeEach(() => vi.clearAllMocks())` so call counts never leak between tests.

---

## The Litmus Test & Mock Smell Threshold

Before keeping any test, apply the observable-behavior litmus test:

- **Pass:** *"When submitting `<LoginForm>` with an invalid email, an accessible alert renders `'Enter a valid email address.'`, marks the email input `aria-invalid='true'`, and does not invoke `onSubmit`."*
- **Fail (wiring test):** *"Clicking submit calls `validateLoginForm` and `setErrors`."*

**Too-many-mocks threshold:** If a single Vitest file requires **4 or more module mocks** (`next/navigation` + `next/headers` + custom helper mocks + storage mocks), pause and refactor:

1. Extract pure validation/normalization logic into `lib/` and unit-test it with zero mocks (`*.spec.ts`).
2. Or promote the test to an MSW integration test (`*.integration-spec.ts(x)`) or Playwright journey (`tests/*.e2e-spec.ts`) where collaborators run for real.

---

## Forbidden Moves

- ❌ `vi.mock("@/components/ui/button")` or `vi.mock("@/components/ui/text-field")`
- ❌ `vi.mock("@/lib/utils")`
- ❌ `vi.mock("next/link")` or `vi.mock("next/image")`
- ❌ `globalThis.fetch = vi.fn()` or `vi.spyOn(globalThis, "fetch")` in BFF or API integration tests (use MSW `server.use(...)`)
- ❌ Mocking a BFF route module (`vi.mock("@/app/api/auth/login/route")`) when testing a client flow — let `fetch("/api/auth/login")` hit MSW instead
