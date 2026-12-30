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

### BFF Architecture & Environment Networking

- **Strict BFF Model (`lib/env.ts` as Single Source of Truth):**
  - The browser never talks to the upstream API directly. Client Components fetch from **same-origin Route Handlers** only (e.g., `/api/...`), which proxy to the upstream API server-side.
  - `API_URL` is the canonical upstream API base URL and is **strictly server-only** (`server: { API_URL: z.url() }` in `lib/env.ts` via `@t3-oss/env-nextjs` + Zod v4). There is **no** client-exposed (`NEXT_PUBLIC_*`) variant for the backend URL; future `NEXT_PUBLIC_*` keys are reserved for browser-safe media/public endpoints only (e.g., `NEXT_PUBLIC_STORAGE_URL`).
- **Host/Browser vs. Container Networking:**
  - Inside `next-frontend`, `localhost` (`127.0.0.1`) resolves **only to `next-frontend` itself**. The concrete value of `API_URL` depends on Docker Compose topology (`http://nestjs-api:3000` on a shared Compose network vs `http://host.docker.internal:3000` from a separate stack); today the stacks are separate, so `.env.local` carries whichever value the local environment can reach.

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

Every change in `next-frontend/` must sequentially pass inside the container (steps 1–4) and on the host (step 5, once Playwright E2E is wired):

1. `npx --no-install next typegen` (when routes, layouts, or `route.ts` change, or `.next/` was cleaned) + `npm run typecheck` (`0` errors)
2. `npm run lint` (`0` errors/warnings)
3. `npm run build` (RSC serialization, `cacheComponents` / PPR static shells, Turbopack bundle)
4. Affected and full Vitest unit & integration suites (`npm test`)
5. Affected and full Playwright E2E suites (`npm run test:e2e` against `http://localhost:3001`, once wired)

## Test Architecture, Conventions & Placement

**Status (Vitest + MSW wired; Playwright E2E pending):** Vitest (`vitest.config.mts` + `vitest.setup.ts`), React Testing Library, `jsdom`, `@next/env`, and schema-driven MSW (`msw/node` + `openapi-msw` under `mocks/`, with `onUnhandledRequest: "error"`) are installed and wired (`npm test`, `npm run test:watch`, `npm run test:cov` — see `docs/tasks/task-next-frontend-msw-foundation/`). `.agents/rules/next-frontend-msw-mocks.md` is the single source of truth for `mocks/` layout, fixture builders, and lifecycle conventions. Playwright (`@playwright/test`, `playwright.config.ts`, `npm run test:e2e`) is **not wired yet** and remains scoped to its dedicated E2E bootstrap task — never install Playwright ad hoc outside that task.

Choose layer, suffix, and folder **before** creating tests:

| Layer | Runner | Suffix | External I/O | Placement & Scope |
| --- | --- | --- | --- | --- |
| **Unit** | Vitest (container) | `*.spec.ts(x)` | Forbidden | Colocated `__tests__/` — pure helpers/validators (`lib/`), hooks, config, isolated primitives (`components/ui/`) |
| **Page & Component Integration** | Vitest + Testing Library (container) | `*.integration-spec.ts(x)` | MSW only (no real network) | Colocated `__tests__/` — composed pages (`app/**/__tests__/`), feature flows/forms (`components/<feature>/__tests__/`), a11y |
| **BFF Integration (Route Handlers)** | Vitest + `msw/node` (container) | `*.integration-spec.ts` | MSW only (no real network) | Colocated `__tests__/` (`app/api/**/__tests__/`) — direct calls to Route Handlers (`GET`, `POST`, `PATCH`, `DELETE`) |
| **Browser E2E** | Playwright (host) | `*.e2e-spec.ts` | Real browser + running app | Root `tests/` — multi-route browser journeys, navigation, `async` RSC/`<Suspense>`, `<Activity>` on `http://localhost:3001` |

- **Suffixes & Disjoint Configs:** Use hyphenated **`*.integration-spec.ts(x)`** and **`*.e2e-spec.ts`** (never dot-separated `*.integration.spec.*` / `*.e2e.spec.*`). Configure `vitest.config.mts` (`@vitejs/plugin-react` + `resolve.tsconfigPaths: true`) to include `**/__tests__/**/*.?(integration-)spec.{ts,tsx}` and exclude `tests/**`; set `testDir: "./tests"` (`testMatch: /.*\.e2e-spec\.ts/`) in `playwright.config.ts`.
- **Network Isolation & Sequential Execution:** Vitest suites must **never** open real network connections (all HTTP is intercepted offline via `msw/node` in `mocks/`). Run `npm test` (container) and `npm run test:e2e` (host against `http://localhost:3001`) sequentially. File-level test and MSW authoring rules live in `.agents/rules/next-frontend-testing.md` and `.agents/rules/next-frontend-msw-mocks.md`.

## Architecture & Project Structure

- **Stack:** Next.js App Router (RSC by default, Turbopack), React 19, TypeScript (`strict: true`), Tailwind CSS v4 (`@tailwindcss/turbopack`), `tw-animate-css`, `shadcn` (`radix-nova`), unified `radix-ui`, `class-variance-authority` (`cva`), `cn` (`cn/config`), `openapi-typescript`, `openapi-fetch`, `server-only`, `openapi-msw`, Vitest (`@testing-library/react`), MSW (`msw/node`), and Playwright (`@playwright/test`). Check `package.json` for exact versions.
- **Role in StreamTube (`docs/diagrams/software-arch.mermaid`):** Next.js 16.5 web app calling the backend API over REST and streaming media from Object Storage (S3/MinIO); anonymous users watch freely, authenticated users upload/manage videos and use social features.
- **Directory Map & File Naming:** Use `kebab-case` for all file and folder names (`text-field.tsx`, `public/` assets, `*.spec.ts(x)`, `*.integration-spec.ts(x)`, `*.e2e-spec.ts`). Vitest suites live in colocated `__tests__/` inside `app/`, `components/`, and `lib/`:
  - `app/` — App Router layouts, pages, global styles (`globals.css`), and BFF Route Handlers (`app/api/**/route.ts`, never at the same segment as `page.tsx`).
  - `components/ui/` — Reusable, domain-agnostic `shadcn` design-system primitives (zero API calls or domain logic).
  - `components/icons/` — Custom SVG icon React components (zero external icon libraries).
  - `components/<feature>/` — Feature UI compositions decoupled from HTTP transport.
  - `lib/` — OpenAPI & BFF contracts/clients (`lib/api/`), validated env config (`lib/env.ts`), and pure utilities (`lib/utils.ts`).
  - `mocks/` — Schema-driven MSW fake API (`msw/node` + `openapi-msw`, per `.agents/rules/next-frontend-msw-mocks.md`) wired once in `vitest.setup.ts`.
  - `public/` — Static brand marks, spinners, illustrations, and raster images.
  - `tests/` — Playwright E2E browser suites (`tests/*.e2e-spec.ts`) at `next-frontend/` root.
- **Next.js 16.5 Runtime (`next.config.ts`):** `cacheComponents: true` (Cache Components, PPR, and `<Activity>` route state preservation; data fetching is dynamic by default with explicit `"use cache"` opt-in) and `partialPrefetching: true` on the Node.js runtime. Source-level TypeScript and Next.js coding rules live in `.agents/rules/next-frontend-code-quality.md`.

## API & OpenAPI Contract Architecture

Source of architectural decisions: `docs/decisions/technical-decisions-next-frontend-openapi-typing.md` (`TD-01`..`TD-05`). Detailed authoring rules live in `.agents/rules/next-frontend-bff-api.md`.

- **Contract Chain (Single Source of Truth):** `next-frontend/openapi.json` (git-ignored local copy synced on the host via `bash scripts/sync-openapi.sh`) → `lib/api/schema.d.ts` (generated offline in the container via `npm run api:types`, enforced in CI by `.github/workflows/openapi-freshness.yml`) → `lib/api/contracts.ts` (single zero-runtime barrel exporting wire DTO aliases and `ApiError`) + `lib/api/bff-schema.ts` (`BffPaths` map for implemented `/api/*` routes). Never handwrite duplicate upstream DTOs or edit `openapi.json` / `lib/api/schema.d.ts` manually.
- **Server/Client Transport Isolation:** Server code (BFF Route Handlers, Server Actions, and RSCs) calls the upstream API exclusively via `@/lib/api/nest-client` (`server-only`, `baseUrl: env.API_URL`). Browser code (Client Components and client hooks) calls same-origin Route Handlers exclusively via `@/lib/api/bff-client` (`baseUrl: "/api"`).

## Design System & UI Policy

Detailed token catalogs, primitive anatomy, SVG authoring, and JSX accessibility rules live in `.agents/rules/next-frontend-ui.md`.

- **Token Source of Truth (`app/globals.css`):** Tailwind v4 CSS-first single registry for light/dark semantic variables and `@theme inline` utilities (no `tailwind.config.*`, CSS Modules, or hardcoded values; custom theme groups sync with `createCn` in `lib/utils.ts`).
- **shadcn Primitives Aligned to Figma (`components/ui/`):** Install new primitives inside the container via `npx shadcn@latest add <component>`, then reconcile them against the StreamTube Figma specification before consuming them in features.
- **Custom SVG Icons & Static Assets (`components/icons/` & `public/`):** **Never** install or import external icon libraries (e.g., `lucide-react`) — author UI icons as custom SVG components in `components/icons/`, and place non-icon static assets in `public/`.

## Figma MCP Integration

- **Mandatory Skills:** Load `figma-design-to-code` **before** `get_design_context`, `figma-code-connect` for `.figma.ts` templates (parserless `figma.code` only — never `.figma.tsx`), and `figma-use` **before** `use_figma`. Pass `clientLanguages: "typescript"` and `clientFrameworks: "react"` where supported, and follow the loaded skill's session, screenshot, sparse-node, and asset verification workflow.
- **StreamTube Adaptation Rules:**
  - Treat `get_design_context` output as a visual/structural reference — replace absolute positioning with Flex/Grid layout and map all colors, typography, spacing, radii, and shadows to `app/globals.css` tokens (`get_variable_defs` / `get_code_connect_map`).
  - Reuse `components/ui/*` primitives and `components/icons/*` icons. Create new UI icons from the exact Figma-exported SVG geometry in `components/icons/` (never hand-draw paths, override root SVG `width`/`height`, or add icon packages) and download non-icon static media to `public/` (leaving **no** temporary Figma URLs in committed code; if a local desktop MCP server returns `localhost` sources during prototyping, use them directly instead of placeholders).
  - Verify 1:1 visual parity (including interactive states and dark-mode tokens) against the Figma screenshot, then pass the full Definition of Done (`npx --no-install next typegen`, `npm run typecheck`, `npm run lint`, `npm run build`, and affected/full `npm test` / `npm run test:e2e` suites).
