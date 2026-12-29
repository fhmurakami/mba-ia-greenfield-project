<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# AGENTS.md

## Development Environment & Environment Variables

This project runs inside Docker (`next-frontend/Dockerfile.dev` + `next-frontend/compose.yaml`). Pass `-f next-frontend/compose.yaml` from the monorepo root and `-T` for non-interactive commands:

```bash
docker compose -f next-frontend/compose.yaml up -d   # Start idle container (does NOT boot Next.js)
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm install
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run dev  # Only when requested (daemon mode)
```

- **Default Startup Behavior:** `up -d` starts only the idle container (`tail -f /dev/null`, no Next.js boot). **Never** start `npm run dev` or `npm run start` unless explicitly requested; when started, verify via `curl -I http://localhost:3001` (`HTTP/1.1 200 OK`). Builds, linting, typechecking, Vitest (`npm test`, including `msw/node` BFF tests), and `npm run api:types` run **completely offline** without the backend stack.
- **Service & Port Mapping (`compose.yaml`):** `next-frontend` (`node:25.6.0-slim`, `WORKDIR /home/node/app`, `USER node`) mounts `.:/home/node/app` and publishes `"3001:3000"` (host `http://localhost:3001`, avoiding `nestjs-api` on `:3000`). Align backend `APP_URL` / CORS origins with `http://localhost:3001`.
- **`.env*` Load Order & Git Hygiene:** Next.js reads `.env*` directly from `/home/node/app` (never duplicated in `compose.yaml`): `process.env` → `.env.$(NODE_ENV).local` → `.env.local` (skipped when `NODE_ENV=test`) → `.env.$(NODE_ENV)` → `.env`. `.gitignore` ignores `.env*` (`!/.env.example` and `!/.env.test` whitelisted) — never commit secrets/local env files, keep safe dev defaults in `.env.example` and deterministic test defaults in `.env.test`, and never set `NODE_ENV` manually during `next dev`/`next build`.

### Critical Environment Variables & Networking

- **Strict BFF Model (`lib/env.ts` as Single Source of Truth):**
  - The browser never talks to the upstream API directly. Client Components fetch from **same-origin Route Handlers** only (e.g., `fetch("/api/...")`), which proxy to the upstream API server-side.
  - `API_URL` is the canonical upstream API base URL and is **strictly server-only** (`server: { API_URL: z.url() }` in `lib/env.ts` via `@t3-oss/env-nextjs` + Zod v4). Accessing `env.API_URL` from a Client Component throws at runtime. There is **no** client-exposed (`NEXT_PUBLIC_*`) variant for the backend URL.
  - Feature code **must** import `env` from `@/lib/env` rather than reading `process.env.*` directly (the only exceptions are `lib/env.ts` itself and non-Next contexts bootstrapping env via `loadEnvConfig(process.cwd())` from `@next/env`).
- **Server-Only vs. Browser-Inlined (`NEXT_PUBLIC_*`):**
  - Non-`NEXT_PUBLIC_` variables (`API_URL`) are **server-only** (BFF Route Handlers, RSCs, Server Actions, `instrumentation.ts`). Never prefix secrets, signing keys, internal tokens, or `API_URL` with `NEXT_PUBLIC_`.
  - Future `NEXT_PUBLIC_*` variables (e.g., `NEXT_PUBLIC_STORAGE_URL` planned for Phase 03 media streaming) are inlined at `next build` time and **must** use static property access (`process.env.NEXT_PUBLIC_*` — never `process.env[key]` or `const env = process.env`).
- **Host/Browser vs. Container Networking:**
  - **Server-side requests (`API_URL`):** Inside `next-frontend`, `localhost` (`127.0.0.1`) resolves **only to `next-frontend` itself**. The concrete value of `API_URL` depends on Docker Compose topology (`http://nestjs-api:3000` on a shared Compose network vs `http://host.docker.internal:3000` from a separate stack); today the stacks are separate, so `.env.local` carries whichever value the local environment can reach.
- **Runtime Reads under `cacheComponents: true`:** Read deployment-varying server vars inside a dynamic request context (`await connection()` from `next/server`, `cookies()`, or `headers()`) so they are not frozen into the static App Shell.

## Commands & Quality Gates

**Strict rule:** run `npm`, `npx`, `node`, `tsc`, `vitest`, and `shadcn` **inside the `next-frontend` container** (not on the host) to keep Node version, env, and bind-mount ownership consistent. The only host-only npm script exception is `npm run test:e2e` (Playwright runs on the host against `http://localhost:3001`, keeping `Dockerfile.dev` slim without browser binaries).

### Container commands (prefix with `docker compose -f next-frontend/compose.yaml exec -T next-frontend`)

```bash
npm run dev                  # Dev server :3000 -> host :3001 (daemon mode, only when requested)
npm run build                # Production build
npm run start                # Production server after build (daemon mode, only when requested)
npm run api:types            # Regenerate lib/api/schema.d.ts from local ./openapi.json
npm run api:check            # Re-run OpenAPI typegen for CI/drift checks (pair with git diff --exit-code)
npm test                     # Vitest unit (*.spec) + integration (*.integration-spec) via vitest run
npm test -- login-form       # Run matching Vitest suite(s) in colocated __tests__/
npm run test:watch           # Vitest watch mode (daemon mode, only when requested)
npm run test:cov             # Vitest coverage report
npm run typecheck            # TypeScript check (tsc --noEmit) — MUST exit 0
npm run lint                 # ESLint — MUST pass cleanly
npx --no-install next typegen      # Generate .next/types (LayoutProps / PageProps / RouteContext)
npx shadcn@latest add <component>  # Add a shadcn primitive — respects components.json
```

### Host-only commands

```bash
# Container lifecycle & probe (from monorepo root)
docker compose -f next-frontend/compose.yaml up -d
docker compose -f next-frontend/compose.yaml ps
docker compose -f next-frontend/compose.yaml logs next-frontend
docker compose -f next-frontend/compose.yaml down
curl -I http://localhost:3001  # Expect HTTP/1.1 200 OK after starting dev/start

# OpenAPI spec sync (from monorepo root) & Playwright E2E (from next-frontend/)
bash scripts/sync-openapi.sh       # Sync upstream openapi.json into git-ignored next-frontend/openapi.json
npm run test:e2e                   # Playwright E2E suites (tests/*.e2e-spec.ts) vs http://localhost:3001
npm run test:e2e -- auth.e2e-spec  # Run matching Playwright E2E suite(s)
```

### Long-running Processes

Non-exiting commands (`npm run dev`, `npm run start`, `npm run test:watch`, `npm run test:e2e -- --ui`) must run in background/daemon mode so the agent never blocks. Configure `npm test` with `vitest run` (never bare `vitest`, which defaults to watch mode).

### Definition of Done (Sequential Verification)

Every change in `next-frontend/` must sequentially pass inside the container (steps 1–4) and on the host (step 5; steps 4–5 apply once test scripts exist):

1. `npx --no-install next typegen` (when routes, layouts, or `route.ts` change, or `.next/` was cleaned) + `npm run typecheck` (`0` errors)
2. `npm run lint` (`0` errors/warnings)
3. `npm run build` (RSC serialization, `cacheComponents` / PPR static shells, Turbopack bundle)
4. Affected and full Vitest unit & integration suites (`npm test`)
5. Affected and full Playwright E2E suites (`npm run test:e2e` against `http://localhost:3001`)

## Test Architecture, Conventions & Placement

**Status (test-runner bootstrap pending):** Schema-driven MSW packages (`msw`, `openapi-msw`) and fixtures (`mocks/http.ts`, `mocks/handlers.ts`, `mocks/server.ts`) are installed and typechecked, while the test-runner tooling (`vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@playwright/test`), configs (`vitest.config.mts`, `vitest.setup.ts`, `playwright.config.ts`), and `test*` scripts in `package.json` are **not wired yet** (running them fails today). Install and wire the runners only in the dedicated bootstrap task — until then, never install ad hoc or invent commands; flag the gap instead.

Choose layer, suffix, and folder **before** creating tests:

| Layer | Runner | Suffix | External I/O | Placement & Scope |
| --- | --- | --- | --- | --- |
| **Unit** | Vitest (container) | `*.spec.ts(x)` | Forbidden | Colocated `__tests__/` — pure helpers/validators (`lib/`), hooks, config, isolated primitives (`components/ui/`) |
| **Page & Component Integration** | Vitest + Testing Library (container) | `*.integration-spec.ts(x)` | MSW only (no real network) | Colocated `__tests__/` — composed pages (`app/**/__tests__/`), feature flows/forms (`components/<feature>/__tests__/`), a11y |
| **BFF Integration (Route Handlers)** | Vitest + `msw/node` (container) | `*.integration-spec.ts` | MSW only (no real network) | Colocated `__tests__/` (`app/api/**/__tests__/`) — direct calls to Route Handlers (`GET`, `POST`, `PATCH`, `DELETE`) |
| **Browser E2E** | Playwright (host) | `*.e2e-spec.ts` | Real browser + running app | Root `tests/` — multi-route browser journeys, navigation, `async` RSC/`<Suspense>`, `<Activity>` on `http://localhost:3001` |

- **Suffixes & Disjoint Configs:** Use hyphenated **`*.integration-spec.ts(x)`** and **`*.e2e-spec.ts`** (never dot-separated `*.integration.spec.*` / `*.e2e.spec.*`). Configure `vitest.config.mts` (`@vitejs/plugin-react` + `vite-tsconfig-paths`) to include `**/__tests__/**/*.?(integration-)spec.{ts,tsx}` and exclude `tests/**`; set `testDir: "./tests"` (`testMatch: /.*\.e2e-spec\.ts/`) in `playwright.config.ts`.
- **Unit, Page & Component Integration (Vitest):** Assert via accessible semantics (`getByRole`, `getByLabelText`, `aria-invalid`, `role="alert"`) and `@testing-library/user-event` — never internal state. Vitest cannot render `async` RSCs or run the App Router navigation runtime (`onNavigate`, `useLinkStatus`): test sync pages/components and extracted presentational subcomponents in Vitest (mocking `next/navigation` explicitly), and cover `async` RSC streaming and navigation in Playwright. Load `.env*` outside Next.js via `@next/env` (`loadEnvConfig`; `.env.local` is skipped when `NODE_ENV=test`).
- **BFF Integration — Route Handlers + MSW (`mocks/`):** A Vitest test hitting the real upstream API over the network **must not** exist (nor manual `global.fetch` stubs); use MSW or write a Playwright `*.e2e-spec.ts`. Keep shared schema-driven MSW fixtures at `next-frontend/` root: `mocks/http.ts` (`nestHttp = createOpenApiHttp<paths>({ baseUrl: env.API_URL })` and `bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" })` via `openapi-msw`, reserving `.untyped` for deliberate fault injection), `mocks/handlers.ts` (`nestHandlers`, `bffHandlers`, and combined `handlers` typed against `lib/api/schema.d.ts`, `BffPaths`, and `ApiError`), and `mocks/server.ts` (`setupServer(...handlers)` wired **once** in Vitest `setupFiles` with `listen({ onUnhandledRequest: "error" })` / `resetHandlers()` / `close()`; override per-test via `server.use(...)`). Import handlers via `@/app/api/.../route`, pass `Request`/`NextRequest` (plus `{ params: Promise.resolve({ ... }) }` for `RouteContext<"/...">`), and assert the `Response`/`NextResponse` (use `@vitest-environment node` if global env is `jsdom`).
- **Browser E2E (Playwright in `tests/`):** Set `baseURL: "http://localhost:3001"` (`page.goto("/...")`) and run `npm test` and `npm run test:e2e` sequentially. Under `cacheComponents: true`, previous pages stay mounted in `<Activity mode="hidden">` — use visibility-aware locators (`page.getByRole(...)` or `.filter({ visible: true })`) and `waitForURL` before asserting shared landmarks.

## Architecture, Project Structure & Layer Separation

- **Stack:** Next.js App Router (RSC by default, Turbopack), React 19, TypeScript (`strict: true`), Tailwind CSS v4 (`@tailwindcss/turbopack`), `tw-animate-css`, `shadcn` (`radix-nova`), unified `radix-ui`, `class-variance-authority` (`cva`), `cn` (`cn/config`), `openapi-typescript`, `openapi-fetch`, `server-only`, `openapi-msw`, Vitest (`@testing-library/react`), MSW (`msw/node`), and Playwright (`@playwright/test`). Check `package.json` for exact versions.
- **Role in StreamTube (`docs/diagrams/software-arch.mermaid`):** Next.js 16.5 web app calling the backend API over REST and streaming media from Object Storage (S3/MinIO); anonymous users watch freely, authenticated users upload/manage videos and use social features.
- **Project Structure & Layer Boundaries** (Vitest suites live in colocated `__tests__/` inside `app/`, `components/`, and `lib/`):
  - `app/` — App Router layouts, pages, and BFF Route Handlers (`app/api/**/route.ts`, never at the same segment as `page.tsx`). `globals.css` owns CSS variables and `@theme inline` tokens; `layout.tsx` loads `Inter` and `Geist_Mono` via `next/font/google`. Keep `layout.tsx` and `page.tsx` as thin **Server Components** owning `Metadata`, route params, server fetching, and `<Suspense>` boundaries — delegate interactive UI to `components/<feature>/`.
  - `components/ui/` — Reusable, domain-agnostic design-system primitives (`Button`, `Card`, `TextField`, `FormLabel`, `BrandLogo`, `AuthFooter`, etc.) with zero API calls or domain logic.
  - `components/icons/` — Custom SVG icon React components (zero external icon libraries).
  - `components/<feature>/` — Feature UI compositions (e.g., `components/auth/login-form.tsx`). Add `"use client"` only at the narrowest interactive leaf/form boundary needing state, hooks, or events, and accept typed data/callback props (`LoginFormValues`, `LoginFormProps`) to stay decoupled from HTTP transport.
  - `lib/` — Typed OpenAPI & BFF contract layer (`lib/api/schema.d.ts`, `lib/api/contracts.ts`, `lib/api/bff-schema.ts`), isolated HTTP clients (`lib/api/nest-client.ts` marked `server-only` over `env.API_URL` for BFF Route Handlers & RSCs; `lib/api/bff-client.ts` over `/api` for Client Components), centralized env config (`lib/env.ts`), and pure utilities (`lib/utils.ts` configures `cn()` via `createCn` from `"cn/config"`).
  - `mocks/` — Schema-driven MSW fake API (`mocks/http.ts` via `openapi-msw`, `mocks/handlers.ts`, and `mocks/server.ts` via `msw/node`), wired once in Vitest `setupFiles`.
  - `public/` — Static brand marks, spinners, illustrations, and raster images (`streamtube-logo.svg`, `button-spinner.svg`).
  - `tests/` — Playwright E2E browser suites (`tests/*.e2e-spec.ts`) at `next-frontend/` root.
- **Next.js 16.5 Runtime (`next.config.ts`):**
  - **`cacheComponents: true` & `partialPrefetching: true`:** Enables Cache Components, Partial Prerendering (PPR), and Partial Prefetching (reusable per-route App Shells). Data fetching is **dynamic by default**; opt into caching explicitly via `"use cache"` (`cacheLife`, `cacheTag`). Keep the Node.js runtime — **never** export incompatible legacy route segment configs (`runtime`, `experimental_ppr`, `dynamic`, `fetchCache`, `revalidate`).
  - **Navigation State Preservation (`<Activity>`):** With `cacheComponents: true`, Next.js keeps recently visited routes mounted in `<Activity mode="hidden">` during client navigation rather than unmounting them. Always clean up side effects in `useEffect` return functions and reset transient UI state (dialogs, menus, alerts) on navigation when needed.
  - **Typed Route Props & Async Request APIs:** Use Next.js 16 globally generated route helpers (`LayoutProps<"/...">`, `PageProps<"/...">`, `RouteContext<"/...">`) and always `await` `params`, `searchParams`, `cookies()`, and `headers()`.

## Code, Naming & Accessibility Conventions

- **Path Aliases, File Naming & Exports:** Always use `@/*` path aliases (never deep relative paths). Use `kebab-case` for files/folders (`text-field.tsx`, `public/` assets, `*.spec.ts(x)`, `*.integration-spec.ts(x)`, `*.e2e-spec.ts`) and **named `PascalCase` exports** for components and prop types (`export function TextField`, `export interface TextFieldProps`; default exports only in App Router `page.tsx`/`layout.tsx`, and named HTTP method exports `GET`/`POST`/etc. in `route.ts`).
- **React 19, Static Assets & Next.js Primitives:** Extend `ComponentPropsWithRef<Element>` directly (do **not** use `forwardRef`) and accept `className`. Store non-icon static assets (brand logos, spinners, illustrations, raster images) in `public/` (`kebab-case`) and render with `next/image` (`<Image>` with explicit intrinsic `width`/`height`; `priority` / `preload` only above the fold) and `next/link` (`<Link>`).
- **Accessibility (a11y):** Pair inputs with `FormLabel` (`htmlFor` + `id`), expose errors with `aria-invalid` + `aria-describedby` + `role="alert"`, preserve visible keyboard focus (`focus-visible:outline-none` + `focus-visible:shadow-focus-ring` or `focus-visible:ring-[3px]`), and mark decorative graphics `alt=""` + `aria-hidden="true"`.

## API & OpenAPI Contract Conventions

Source of architectural decisions: `docs/decisions/technical-decisions-next-frontend-openapi-typing.md` (`TD-01`..`TD-05`). Scoped file-level rules live in `.agents/rules/next-frontend-bff-api.md`, `.agents/rules/next-frontend-msw-mocks.md`, `.agents/rules/next-frontend-testing.md`, `.agents/rules/next-frontend-code-quality.md`, and `.agents/rules/next-frontend-ui.md`.

- **Single Source of Truth (`openapi.json` & `lib/api/schema.d.ts`):** `next-frontend/openapi.json` is a git-ignored local copy synced from the upstream OpenAPI spec into the container bind mount (`bash scripts/sync-openapi.sh`) to avoid duplicating the spec in git, and `lib/api/schema.d.ts` (`paths`, `operations`, `components["schemas"]`) is generated offline inside the `next-frontend` container via `npm run api:types` — never handwrite duplicate DTO interfaces or edit `openapi.json` / `lib/api/schema.d.ts` manually.
- **OpenAPI Sync & CI Freshness Gate:** Whenever the upstream OpenAPI spec changes: (1) sync it on the host via `bash scripts/sync-openapi.sh`, (2) regenerate types inside the frontend container (`docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run api:types`), and (3) commit the updated `next-frontend/lib/api/schema.d.ts` (`next-frontend/openapi.json` stays git-ignored). `.github/workflows/openapi-freshness.yml` enforces zero drift in CI (`bash scripts/sync-openapi.sh` + `npm run api:check` + `git diff --exit-code next-frontend/lib/api/schema.d.ts`).
- **Shared Contract Barrel (`lib/api/contracts.ts`) & Derived BFF Schema (`lib/api/bff-schema.ts`):** `lib/api/contracts.ts` is the only module outside `mocks/` authorized to import `./schema` (enforced by ESLint `no-restricted-imports`). Feature code, Route Handlers, RSCs, and Client Components import zero-runtime `export type` DTO/response aliases and `ApiError` (`components["schemas"]["ErrorResponseDto"]`) from `@/lib/api/contracts` (never raw `paths`/`operations`/`components`). Register every implemented `app/api/**/route.ts` endpoint in `BffPaths` (`@/lib/api/bff-schema`, using `BffPassthroughPath` for 1:1 passthrough routes and `BffWithAdaptedResponse` / `BffWithoutRequestBody` when a Route Handler reshapes payloads or converts tokens into `httpOnly` cookies).
- **Server/Client Transport Isolation (`lib/api/nest-client.ts` vs `lib/api/bff-client.ts`):** BFF Route Handlers, Server Actions, and RSCs call the upstream API through `@/lib/api/nest-client` (`import "server-only"`, `baseUrl: env.API_URL` — use `getPublicNestClient()` inside `"use cache"` scopes without `cookies()`, and `getAuthenticatedNestClient()` in dynamic / `"use cache: private"` / Route Handler scopes to forward `Authorization: Bearer <token>`). Client Components (`"use client"`) and client hooks must **only** import `@/lib/api/bff-client` (`bffClient`, `baseUrl: "/api"`).
- **Standardized Error Handling:** Consume the discriminated `{ data, error, response }` tuple from `openapi-fetch` (`ApiError` / `ErrorResponseDto`: `{ statusCode, error, message }`, with `UPPER_SNAKE_CASE` `error` codes and `string | string[]` `message`) and surface errors via accessible alerts (`role="alert"`, `aria-invalid`).

## Design System, Tokens & UI Primitives

### Design Tokens & Styling (`app/globals.css` & `lib/utils.ts`)

`app/globals.css` is the single source of truth (Tailwind v4 CSS-first — **no** `tailwind.config.*`, CSS Modules, or inline styles). Always read `app/globals.css` when mapping styles:

- **Semantic Colors & Dark Mode:** `:root` and `@media (prefers-color-scheme: dark)` adapt automatically. **IMPORTANT:** Never hardcode hex/RGB values or stock Tailwind colors (`bg-white`, `text-black`, `bg-zinc-*`) when a semantic token exists (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `bg-primary`, `bg-secondary`, `border-border`, `bg-input-background`, `border-ring`, `text-link`, `bg-overlay`, `bg-destructive`, `text-destructive-text`, `bg-success`, `text-success-text`, `bg-warning`, `text-warning-text`, `bg-sidebar`, `bg-progress-track`). Use primitive palettes in `@theme inline` (`red-*`, `blue-*`, `almost-black-*`, `neutral-*`) only when no semantic token fits.
- **Composite Typography:** **IMPORTANT:** Always use the composite utilities from `@theme inline` (which bundle size, line-height, and weight) instead of `text-sm`/`text-xl` or arbitrary `text-[14px]`: `text-display`, `text-h1`..`text-h3`, `text-body-lg`, `text-body-md`, `text-caption`, `text-label-md`..`text-label-2xl`, `text-helper`, `text-overlay`.
- **Spacing, Radius & Shadows:**
  - Fractional spacing steps use **hyphens** (`0-5` = 2px, `1-5` = 6px, `2-5` = 10px, `3-5` = 14px, e.g., `gap-0-5`, `py-1-5`) alongside standard `1` (4px)..`20` (80px).
  - Border radii use `rounded-none`, `rounded-0-5`, `rounded-1` (4px), `rounded-1-5` (6px), `rounded-2` (8px), `rounded-3` (12px), `rounded-4` (16px), `rounded-5` (5px), `rounded-6` (6px), `rounded-full` (or semantic aliases `rounded-xs`..`rounded-4xl`).
  - Elevation uses named tokens: `shadow-card`, `shadow-drawer-left`, `shadow-button-focus`, `shadow-showcase-card`, `shadow-focus-ring`.
- **`cn()` Theme Sync:** **IMPORTANT:** Whenever adding a custom `@theme inline` token under `text`, `radius`, `spacing`, `shadow`, or `font-weight` in `app/globals.css`, register its suffix in `lib/utils.ts` (`createCn`) so conflicting classes merge properly.

### UI Primitives & Custom SVG Icons

- **Reuse First:** **IMPORTANT:** Inspect `components/ui/` and `components/icons/` before writing raw `<button>`, `<input>`, `<label>`, or `<svg>` markup. Follow `components/ui/button.tsx` as the canonical reference for multi-variant primitives (`cva`, `cn()`, `data-slot` / `data-variant` / `data-size`, and `Slot` from unified `"radix-ui"` — never `@radix-ui/react-*`).
- **shadcn Primitive Alignment with Figma:** **IMPORTANT:** Whenever a `shadcn` primitive is installed and has a corresponding component in the StreamTube Figma design system, you MUST update the installed primitive in `components/ui/` to match the Figma specification (variants, sizes, interactive states, spacing, radii, composite typography, semantic tokens, and `components/icons/*` SVGs — removing any default Lucide imports or unaligned stock styles) before using it.
- **Custom SVG Icons (`components/icons/`):** **IMPORTANT:** Do **NOT** install or import any external icon library. Author all UI icons as custom React components in `components/icons/<name>.tsx` (`ComponentPropsWithRef<"svg">`, preserving original `viewBox` and root `width`/`height`, defaulting `aria-hidden="true"`, and using `currentColor` for monochromatic fills/strokes so parent text colors and `Button`'s `[&_svg]` sizing selectors apply).

## Figma MCP Integration

- **Mandatory Skills:** Load `figma-design-to-code` **before** `get_design_context`, `figma-code-connect` for `.figma.ts` templates (parserless `figma.code` only — never `.figma.tsx`), and `figma-use` **before** `use_figma`. Pass `clientLanguages: "typescript"` and `clientFrameworks: "react"` where supported, and follow the loaded skill's session, screenshot, sparse-node, and asset verification workflow.
- **StreamTube Adaptation Rules:**
  - Treat `get_design_context` output as a visual/structural reference — replace absolute positioning with Flex/Grid layout and map all colors, typography, spacing, radii, and shadows to `app/globals.css` tokens (`get_variable_defs` / `get_code_connect_map`).
  - Reuse `components/ui/*` primitives and `components/icons/*` icons. Create new UI icons from the exact Figma-exported SVG geometry in `components/icons/` (never hand-draw paths, override root SVG `width`/`height`, or add icon packages) and download non-icon static media to `public/` (leaving **no** temporary Figma URLs in committed code; if a local desktop MCP server returns `localhost` sources during prototyping, use them directly instead of placeholders).
  - Verify 1:1 visual parity (including interactive states and dark-mode tokens) against the Figma screenshot, then pass the full Definition of Done (`npx --no-install next typegen`, `npm run typecheck`, `npm run lint`, `npm run build`, and affected/full `npm test` / `npm run test:e2e` suites).
