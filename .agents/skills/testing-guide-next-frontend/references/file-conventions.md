> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# File Conventions

All naming, placement, configuration, and execution conventions below mirror `next-frontend/AGENTS.md` and stay aligned with `nestjs-project` hyphenated suffixes.

## Layer → Suffix → Runner → Placement

| Layer | Suffix | Runner & Where It Runs | External I/O | Location |
| --- | --- | --- | --- | --- |
| **Unit** | `*.spec.ts` / `*.spec.tsx` | Vitest (`next-frontend` container) | **Forbidden** | Colocated `__tests__/` next to source (`lib/`, `hooks/`, `components/`) |
| **Page & Component Integration** | `*.integration-spec.ts(x)` | Vitest + Testing Library (`next-frontend` container) | **MSW (`msw/node`) only** | Colocated `__tests__/` (`app/**/__tests__/`, `components/<feature>/__tests__/`) |
| **BFF Integration (Route Handlers)** | `*.integration-spec.ts` | Vitest + `msw/node` (`@vitest-environment node`, container) | **MSW (`msw/node`) only** | Colocated `app/api/**/__tests__/` |
| **Browser E2E** | `*.e2e-spec.ts` | Playwright (**host** vs `http://localhost:3001`) | Real browser + running app | Root `tests/` in `next-frontend/` |

> **Strict suffix rule:** Always use hyphenated **`*.integration-spec.ts(x)`** and **`*.e2e-spec.ts`** — never dot-separated `*.integration.spec.*`, `*.e2e.spec.*`, or `*.test.*`.

---

## Directory Layout

```
next-frontend/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── login/
│   │   ├── page.tsx
│   │   └── __tests__/
│   │       └── page.integration-spec.tsx       # Sync page + feature flow with MSW (when wired)
│   └── api/
│       └── auth/login/
│           ├── route.ts
│           └── __tests__/
│               └── route.integration-spec.ts   # BFF handler called directly + MSW (@vitest-environment node)
├── components/
│   ├── ui/                                     # Stateless cva primitives skip tests; __tests__/ only if custom a11y/branching exists
│   ├── icons/                                  # Static SVG icons — NO __tests__/
│   └── auth/
│       ├── login-form.tsx
│       └── __tests__/
│           ├── login-form.spec.tsx             # Unit: isolated validation, loading, callback props
│           └── login-form.integration-spec.tsx # Integration: form wired to BFF fetch via MSW
├── hooks/                                      # Created when first shared custom hook lands
│   └── __tests__/
│       └── use-video-upload.spec.ts
├── lib/
│   ├── utils.ts
│   ├── config.ts
│   ├── api/
│   │   ├── schema.d.ts                         # Generated via npm run api:types — never unit-tested
│   │   └── client.ts
│   └── __tests__/
│       ├── utils.spec.ts
│       └── config.spec.ts
├── mocks/
│   ├── http.ts                                 # TEST_API_URL + nestHttp + bffHttp (openapi-msw)
│   ├── errors.ts                               # buildApiError + fault-injection helpers
│   ├── fixtures/                               # Stateless deterministic buildX(overrides?) per domain
│   ├── handlers/                               # Per-domain baseline MSW handlers (health.ts, auth.ts, ...)
│   ├── handlers.ts                             # Barrel composing nestHandlers + bffHandlers
│   └── server.ts                               # setupServer(...handlers) + lifecycle helpers
├── tests/                                      # Playwright Browser E2E ONLY
│   ├── auth.setup.ts                           # storageState authentication producer
│   └── auth.e2e-spec.ts
├── vitest.config.mts
├── vitest.setup.ts
├── playwright.config.ts
└── package.json
```

---

## Config Templates (Reference for Bootstrap)

### `package.json` scripts

Configure `"test"` with `"vitest run"` (never bare `"vitest"`, which enters non-exiting watch mode):

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:cov": "vitest run --coverage",
    "test:e2e": "playwright test"
  }
}
```

### `vitest.config.mts`

Disjoint from Playwright (`tests/**` excluded):

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    globals: false,
    css: false,
    passWithNoTests: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/__tests__/**/*.?(integration-)spec.{ts,tsx}"],
    exclude: ["tests/**", "node_modules/**", ".next/**", "coverage/**"],
    coverage: {
      provider: "v8",
    },
  },
});
```

### `playwright.config.ts`

Runs on the **host** against `http://localhost:3001` (container port `3000` mapped to host `3001` in `next-frontend/compose.yaml`), driving a production build (`npm run build && npm run start`):

```ts
import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";

export default defineConfig({
  testDir: "./tests",
  testMatch: /.*\.e2e-spec\.ts/,
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
```

### Authenticated Playwright `storageState` (`tests/auth.setup.ts`)

Authenticate once per E2E run and save cookies/storage to `tests/.auth/user.json` (gitignored) instead of repeating UI login in every `beforeEach`:

```ts
import { expect, test as setup } from "@playwright/test";

const STORAGE_STATE = "tests/.auth/user.json";

setup("authenticate user", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(process.env.E2E_EMAIL!);
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");
  await page.context().storageState({ path: STORAGE_STATE });
});
```

---

## Commands & Sequential Definition of Done

**Strict container vs. host rule (`next-frontend/AGENTS.md`):** Run Vitest, typegen, typecheck, lint, and build **inside the `next-frontend` container**; run `npm run api:types` and `npm run test:e2e` **on the host**.

```bash
# Inside container (from monorepo root)
docker compose -f next-frontend/compose.yaml exec -T next-frontend npx --no-install next typegen
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run lint
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run build
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm test
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm test -- login-form

# On host (from next-frontend/, against production server on http://localhost:3001)
npm run test:e2e
npm run test:e2e -- auth.e2e-spec
```

---

## Coverage Philosophy (Pragmatic)

`next-frontend` follows a **pragmatic, checklist-driven** testing philosophy — no global percentage threshold is enforced:

- The Feature Implementation Checklist (`§3` in `SKILL.md`) is the authoritative gate: every artifact with branching logic, custom a11y state, configured-lib rules, or HTTP/BFF contracts must have its prescribed tests.
- Enforcing arbitrary line-coverage percentages on a Next.js App Router codebase incentivizes mirror tests on static RSC shells (`app/page.tsx`, `app/layout.tsx`), SVG icons (`components/icons/*`), and stateless `cva` styling wrappers (`components/ui/card.tsx`), which `§2` explicitly forbids.
- Use `npm run test:cov` inside the container as a diagnostic lens on `lib/`, `hooks/`, `app/api/`, and stateful `components/<feature>/` modules — never as an excuse to write class-string or markup mirror tests.

## Code Style in Tests

- Always use `@/*` path aliases (never `../../..`) and `kebab-case` filenames.
- Import `describe`, `it`, `expect`, `vi`, `beforeEach` explicitly from `"vitest"`.
- Query elements by user-perceived semantics (`getByRole`, `getByLabelText`, `findByRole`) and drive interactions with `userEvent.setup()` — never internal state or CSS selectors.
