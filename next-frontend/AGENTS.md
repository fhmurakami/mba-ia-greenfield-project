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

This project runs inside Docker (`next-frontend/Dockerfile.dev` + `next-frontend/compose.yaml`). Always use the `next-frontend` container for development commands (pass `-f next-frontend/compose.yaml` when running from the monorepo root, and `-T` for non-interactive commands):

```bash
# Start container (keeps idle dev container up; does NOT start Next.js server)
docker compose -f next-frontend/compose.yaml up -d
docker compose -f next-frontend/compose.yaml ps

# Install dependencies (first time or when adding packages)
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm install

# Run the dev server (only when explicitly requested, in background/daemon mode)
docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run dev
```

- **Default Startup Behavior:** Starting the environment means starting **only the container** (`up -d`) — `Dockerfile.dev` runs `tail -f /dev/null`, keeping the container alive **without** booting Next.js. **Never** start `npm run dev` or `npm run start` automatically unless the user explicitly asks to run/serve the frontend. When `npm run dev` is started on demand, verify it serves before claiming success (`curl -I http://localhost:3001` — expect `HTTP/1.1 200 OK`). Builds, linting, typechecking, and OpenAPI type generation (`npm run api:types`) run **completely offline** without requiring the backend Docker stack (`db`, `mailpit`, `nestjs-api`) to be running.
- **Service & Port Mapping (`compose.yaml`):** Service `next-frontend` (`node:25.6.0-slim`, `WORKDIR /home/node/app`, `USER node`) mounts `.:/home/node/app` and publishes `"3001:3000"`. Next.js listens on port `3000` inside the container and is reachable on the host at `http://localhost:3001`, avoiding collision with `nestjs-api` (`3000:3000`). Align backend `APP_URL` / CORS origins with `http://localhost:3001`.
- **`.env*` Files, Load Order & Git Hygiene:** Next.js reads `.env*` directly from the mounted `/home/node/app` volume (`next-frontend/`, never duplicated under `environment:` or `env_file:` in `compose.yaml`, and never from `app/` or only the monorepo root) in precedence order: `process.env` → `.env.$(NODE_ENV).local` → `.env.local` (skipped when `NODE_ENV=test`) → `.env.$(NODE_ENV)` → `.env`. `next-frontend/.gitignore` ignores `.env*` — never commit real secrets or `.env*.local` files; when introducing required variables, document safe dev defaults in `next-frontend/.env.example` (whitelisted via `!.env.example` in `.gitignore`). Never set `NODE_ENV` manually during `next dev` or `next build`.

### Critical Environment Variables & Networking

- **Server-Only vs. Browser-Inlined (`NEXT_PUBLIC_*`):**
  - Variables without `NEXT_PUBLIC_` are **server-only** (accessible exclusively in Server Components, Server Actions, Route Handlers, and `instrumentation.ts`). Never prefix secrets, signing keys, or internal tokens with `NEXT_PUBLIC_`.
  - Browser-exposed variables (e.g., `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_STORAGE_URL`) are inlined into client bundles at `next build` time and **must** use static property access (`process.env.NEXT_PUBLIC_API_URL` — never dynamic indexing `process.env[key]` or `const env = process.env`).
- **Host/Browser vs. Container Networking:**
  - **Browser requests (`NEXT_PUBLIC_*`):** Always execute in the user's host browser outside Docker's internal DNS. In local dev, `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_STORAGE_URL` **must** use `localhost` with the published host port (e.g., `http://localhost:3000` for `nestjs-api`) — **never** Docker Compose service names (`http://nestjs-api:3000`).
  - **Server-side requests (`API_URL`):** Inside the `next-frontend` container, `localhost` (`127.0.0.1`) resolves **only to `next-frontend` itself** — never to `nestjs-api`. Today `next-frontend/compose.yaml` and `nestjs-project/compose.yaml` are **separate Compose stacks** (no shared Docker network yet), so server-side fetches from inside `next-frontend` cannot reach host `localhost:3000` or `nestjs-api:3000` until a shared Compose network (or `host.docker.internal`) is configured when the first server-side integration lands. Once attached to a shared network, use the Compose service name (`http://nestjs-api:3000`) for `API_URL` while `NEXT_PUBLIC_API_URL` remains `http://localhost:3000`.
- **Runtime Reads under `cacheComponents: true` & Typed Config:** Server-only variables that vary per deployment environment must be read inside a dynamic request context (`await connection()` from `next/server`, `cookies()`, or `headers()`) so they are not frozen into the prerendered static App Shell. Centralize and validate `process.env` access in a dedicated module under `lib/` (e.g., `lib/config.ts`) instead of reading `process.env` directly in components.

## Commands & Quality Gates

**Strict rule:** run `npm`, `npx`, `node`, `tsc`, and `shadcn` commands **inside the `next-frontend` container** (not on the host) so Node version and environment match Docker/CI and bind-mount files keep consistent ownership. The single exception is `npm run api:types`, which reads `../nestjs-project/openapi.json` outside the container mount and therefore runs on the host.

### Container commands (prefix with `docker compose -f next-frontend/compose.yaml exec -T next-frontend`)

```bash
npm run dev                        # Dev server on container :3000 -> host :3001 (background/daemon mode only when explicitly requested)
npm run build                      # Production build
npm run start                      # Production server after build (background/daemon mode only when explicitly requested)
npm run typecheck                  # TypeScript check (tsc --noEmit) — MUST exit 0
npm run lint                       # ESLint — MUST pass cleanly
npx --no-install next typegen      # Generate .next/types (LayoutProps / PageProps) without a full build
npx shadcn@latest add <component>  # Add a shadcn primitive — respects components.json
```

### Host-only commands

```bash
# Container lifecycle & verification (run from monorepo root)
docker compose -f next-frontend/compose.yaml up -d
docker compose -f next-frontend/compose.yaml ps
docker compose -f next-frontend/compose.yaml logs next-frontend
docker compose -f next-frontend/compose.yaml down
curl -I http://localhost:3001      # Verify dev/prod server responds HTTP/1.1 200 OK (after starting it)

# OpenAPI type generation (run from next-frontend/ — reads ../nestjs-project/openapi.json)
npm run api:types
```

### Long-running Processes

Commands that never exit (`npm run dev`, `npm run start`, and any future watch-mode test runner) must run in background/daemon mode — otherwise the agent blocks indefinitely waiting for the process to return. Only start `dev` or `start` when explicitly requested by the user, and validate with `curl -I http://localhost:3001` (expect `HTTP/1.1 200 OK`) after starting.

### Definition of Done (Sequential Verification)

Every change in `next-frontend/` must sequentially pass inside the `next-frontend` container (`docker compose -f next-frontend/compose.yaml exec -T next-frontend ...`):

1. `npx --no-install next typegen` (required whenever App Router routes/layouts are added or `.next/` was cleaned) followed by `npm run typecheck` (`0` errors)
2. `npm run lint` (`0` errors/warnings breaking ESLint flat config)
3. `npm run build` (verifies RSC serialization, `cacheComponents` / PPR static shell prerendering, and Turbopack bundling)
4. Affected and full test suites (`npm test` / `npm run test:e2e`) once a test runner is configured

## Test Conventions & Placement

- **Current Status:** No test runner (`vitest`, `jest`, `@testing-library/react`, `playwright`) is configured in `next-frontend/package.json` yet. Do **not** install a test framework ad hoc inside an unrelated feature task without an explicit architectural decision in `docs/decisions/`.
- **Planned Layer Placement (when configured):**

| Test Layer | File Suffix | Placement | When to Use |
| --- | --- | --- | --- |
| **Unit (Utilities & API)** | `*.test.ts` / `*.spec.ts` | Colocated in `lib/` | Pure helpers, validators, config parsers, typed API client & error mappers |
| **Component / Feature** | `*.test.tsx` / `*.spec.tsx` | Colocated in `components/` | Interactive Client Components (`"use client"`), accessible roles/labels, keyboard focus, form validation |
| **Browser E2E** | `*.e2e.ts` / `*.spec.ts` | Top-level `e2e/` (or `tests/`) | Full multi-route user journeys against the running stack |

- Assert via accessible semantics (`role`, `label`, `aria-*`), load `.env*` outside the Next.js runtime with `@next/env` (`loadEnvConfig`, noting `.env.local` is skipped when `NODE_ENV=test`), and execute full test commands sequentially rather than concurrently when hitting shared backend containers.

## Architecture, Project Structure & Layer Separation

- **Stack:** Next.js App Router (RSC by default, Turbopack), React 19, TypeScript (`strict: true`), Tailwind CSS v4 (`@tailwindcss/turbopack`), `tw-animate-css`, `shadcn` (`radix-nova`), unified `radix-ui`, `class-variance-authority` (`cva`), `cn` (`cn/config`), and `openapi-typescript`. Check `package.json` for exact versions.
- **Role in StreamTube (`docs/diagrams/software-arch.mermaid`):** First-party Next.js 16.5 web app calling `nestjs-project` over REST and streaming video/thumbnails from Object Storage (S3/MinIO). Anonymous users browse and watch freely; authenticated users upload/manage videos and use social features (likes, comments, subscriptions).
- **Project Structure & Layer Boundaries:**
  - `app/` — App Router layouts/pages (`globals.css` owns all CSS variables and `@theme inline` tokens; `layout.tsx` loads `Inter` and `Geist_Mono` via `next/font/google`). Keep `layout.tsx` and `page.tsx` as thin **Server Components** owning `Metadata`, route params, server data fetching, and `<Suspense>` boundaries — delegate interactive UI to `components/<feature>/` and add `"use client"` only on interactive leaf/feature components that need state, hooks, or event handlers.
  - `components/ui/` — Reusable, domain-agnostic design-system primitives (`Button`, `Card`, `TextField`, `FormLabel`, `BrandLogo`, `AuthFooter`, etc.) with zero API calls or domain business logic.
  - `components/icons/` — Custom SVG icon React components (zero external icon libraries).
  - `components/<feature>/` — Domain UI compositions grouped by feature (e.g., `components/auth/login-form.tsx`). Place `"use client"` at the narrowest interactive leaf/form boundary and accept typed data/callback props (`LoginFormValues`, `LoginFormProps`) to keep UI decoupled from HTTP transport.
  - `lib/` — Typed API contract & client helpers (`lib/api/schema.d.ts`), centralized config, and pure utilities (`lib/utils.ts` configures custom `cn()` via `createCn` from `"cn/config"`).
  - `public/` — Static brand marks, spinners, illustrations, and raster images (`streamtube-logo.svg`, `button-spinner.svg`).
- **Next.js 16.5 Runtime (`next.config.ts`):**
  - **`cacheComponents: true` & `partialPrefetching: true`:** Enables Cache Components, Partial Prerendering (PPR), and Partial Prefetching (reusable per-route App Shells). Data fetching is **dynamic by default**; opt into caching explicitly via `"use cache"` (`cacheLife`, `cacheTag`). Keep the Node.js runtime — **never** export incompatible legacy route segment configs (`runtime`, `experimental_ppr`, `dynamic`, `fetchCache`, `revalidate`).
  - **Navigation State Preservation (`<Activity>`):** With `cacheComponents: true`, Next.js keeps recently visited routes mounted in `<Activity mode="hidden">` during client navigation rather than unmounting them. Always clean up side effects in `useEffect` return functions and reset transient UI state (dialogs, menus, alerts) on navigation when needed.
  - **Typed Route Props & Async Request APIs:** Use Next.js 16 globally generated route helpers (`LayoutProps<"/...">`, `PageProps<"/...">`) and always `await` `params`, `searchParams`, `cookies()`, and `headers()`.

## Code, Naming & Accessibility Conventions

- **Path Aliases, File Naming & Exports:** Always use `@/*` path aliases (never deep relative paths). Use `kebab-case` for files/folders (`text-field.tsx`, `public/` assets) and **named `PascalCase` exports** for components and prop types (`export function TextField`, `export interface TextFieldProps`; default exports only in App Router `page.tsx`/`layout.tsx`).
- **React 19, Static Assets & Next.js Primitives:** Extend `ComponentPropsWithRef<Element>` directly (do **not** use `forwardRef`) and accept `className`. Store non-icon static assets (brand logos, spinners, illustrations, raster images) in `public/` (`kebab-case`) and render with `next/image` (`<Image>` with explicit intrinsic `width`/`height`; `priority` / `preload` only above the fold) and `next/link` (`<Link>`).
- **Accessibility (a11y):** Pair inputs with `FormLabel` (`htmlFor` + `id`), expose errors with `aria-invalid` + `aria-describedby` + `role="alert"`, preserve visible keyboard focus (`focus-visible:outline-none` + `focus-visible:shadow-focus-ring` or `focus-visible:ring-[3px]`), and mark decorative graphics `alt=""` + `aria-hidden="true"`.

## API & OpenAPI Contract Conventions

- **Single Source of Truth (`lib/api/schema.d.ts`):** Consume `paths`, `operations`, and `components["schemas"]` generated offline from `../nestjs-project/openapi.json` — never handwrite duplicate DTO interfaces or edit `lib/api/schema.d.ts` manually.
- **Cross-Subproject Contract Sync:** Whenever backend controllers or DTOs change, first regenerate `nestjs-project/openapi.json` inside the backend container (`docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run openapi:generate`), then run `npm run api:types` from `next-frontend/` on the host (since `../nestjs-project/openapi.json` sits outside the container mount) to update `lib/api/schema.d.ts`.
- **Standardized Error Handling:** Normalize backend standardized errors (`components["schemas"]["ErrorResponseDto"]`: `{ statusCode, error, message }`, with `UPPER_SNAKE_CASE` `error` codes and `string | string[]` `message`) in `lib/api/` and surface them via accessible alerts (`role="alert"`, `aria-invalid`).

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
  - Verify 1:1 visual parity (including interactive states and dark-mode tokens) against the Figma screenshot, then pass the full Definition of Done (`npx --no-install next typegen`, `npm run typecheck`, `npm run lint`, and `npm run build`).

