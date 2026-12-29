---
trigger: glob
globs: "next-frontend/**/*.ts, next-frontend/**/*.tsx"
paths:
  - "next-frontend/**/*.ts"
  - "next-frontend/**/*.tsx"
description: "TypeScript strictness, type-only imports, import grouping, RSC/client boundary, cn(), Next.js 16.5 primitives, and env access"
---

# next-frontend — Code Quality Rules

These rules apply to every TypeScript/TSX file in `next-frontend/`.

## TypeScript & Strictness

- `strict: true` is enabled — **never use `any`**, and ensure `npm run typecheck` (`tsc --noEmit`) exits `0` inside the `next-frontend` container.
- Extend native element props with `ComponentPropsWithRef<"tag">` from `"react"` directly — **do not use `forwardRef`**.
- Use **`import type`** (or inline `{ value, type SomeType }`) whenever a symbol is used exclusively at the type level so type-only imports erase cleanly at compile time.

## Import Order & Path Aliases

Group imports in this order, separated by a single blank line:

1. Side-effect boundary markers (`import "server-only";`) and Node built-ins (`node:...`).
2. Third-party packages (`react`, `next/*`, `openapi-fetch`, `msw`, …).
3. Project `@/*` aliases (`@/components/...`, `@/lib/...`, `@/mocks/...`).
4. Same-folder sibling imports (`./sibling`).

Always use `@/*` aliases for cross-folder imports — **never** deep relative paths (`../../...`). Use `kebab-case` filenames and named `PascalCase` / `camelCase` exports (default exports only in App Router `page.tsx` / `layout.tsx`, and named HTTP verbs `GET` / `POST` / etc. in `route.ts`).

## Next.js 16.5 App Router & RSC/Client Boundary

- Components are **Server Components by default**. Keep `layout.tsx` and `page.tsx` as thin Server Components owning `Metadata`, route params, server fetching, and `<Suspense>` boundaries — delegate interactive UI to `components/<feature>/` accepting typed data/callback props (`*Values`, `*Props`) decoupled from HTTP transport, and add `"use client"` only at the narrowest interactive leaf/form boundary requiring React state, effects, refs, or DOM event handlers.
- `next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true` (data fetching is dynamic by default; opt into caching explicitly via `"use cache"`, `cacheLife`, and `cacheTag`):
  - **Never** export legacy route segment configs (`runtime`, `experimental_ppr`, `dynamic`, `fetchCache`, `revalidate`), and never create `middleware.ts` (use `proxy.ts` in Next.js 16).
  - Always `await` `params`, `searchParams`, `cookies()`, and `headers()`, using generated `LayoutProps<"/...">`, `PageProps<"/...">`, and `RouteContext<"/...">`.
  - Clean up side effects in `useEffect` return functions and reset transient UI state (dialogs, menus, alerts) on navigation when needed so routes preserved in `<Activity mode="hidden">` behave cleanly.
- Use `cn(...)` from `@/lib/utils` for conditional/merged `className` values, `next/image` (`<Image>` with explicit intrinsic `width`/`height`; `priority` / `preload` only above the fold) for non-icon static assets in `public/`, `next/link` (`<Link>`) for internal navigation, and fonts configured via `next/font/google` in `app/layout.tsx`.

## API Contract & Transport Boundaries

- Import shared wire DTOs and `ApiError` exclusively as `import type` aliases from `@/lib/api/contracts` (never `@/lib/api/schema` or raw `paths`/`operations`/`components`).
- Call the upstream API from server code (BFF Route Handlers, RSCs, Server Actions) via `@/lib/api/nest-client`, and call same-origin BFF routes from `"use client"` components and hooks exclusively via `@/lib/api/bff-client` (`/api`).

## Environment Access (`@/lib/env` Only)

- Import `env` from `@/lib/env` (`@t3-oss/env-nextjs` + Zod v4) — **never** read `process.env.*` directly in feature code (the only exceptions are `lib/env.ts` itself, static `process.env.NEXT_PUBLIC_*` property access if public keys are added later — never `process.env[key]` or `const env = process.env` — and standalone non-Next scripts using `loadEnvConfig(process.cwd())` from `@next/env`).
- `env.API_URL` is strictly **server-only**; never expose the backend URL via `NEXT_PUBLIC_*` or import server-only modules in `"use client"` files.
- Under `cacheComponents: true`, read deployment-varying server vars inside a dynamic request context (`await connection()` from `next/server`, `cookies()`, or `headers()`) so they are not frozen into the static App Shell.
