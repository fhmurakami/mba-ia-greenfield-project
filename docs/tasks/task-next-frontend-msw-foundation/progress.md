# task-next-frontend-msw-foundation — Progress

**Status:** completed
**SIs:** 3/3 completed

### SI-1 — Dual-env `mocks/http.ts`, late-bound `fetch` & MSW rule alignment
- **Status:** completed
- **Tests:** smoke-verified via `npm test` + `npm run typecheck`
- **Observations:**
  - Removed `@/lib/env` from `next-frontend/mocks/http.ts`; exported `TEST_API_URL = process.env.API_URL || "http://nestjs-api:3000"` alongside `nestHttp` and `bffHttp`.
  - Updated `bff-client.ts` and `nest-client.ts` with late-bound `(input, init) => globalThis.fetch(input, init)` (preserving `openapi-fetch`'s `requestInitExt`) and lazy per-request DOM-origin resolution via `BffRequest` in `bff-client.ts`.
  - Aligned `.agents/rules/next-frontend-msw-mocks.md` with the Vitest `vitest.setup.ts` lifecycle, frozen `baseX` + `buildX(overrides = {})` fixtures, and the opt-in locally-seeded `@faker-js/faker` policy for future bulk-collection builders.

### SI-2 — Error helpers, deterministic fixtures & modular OpenAPI handlers
- **Status:** completed
- **Tests:** compile-time verified against `lib/api/schema.d.ts` via `npm run typecheck`
- **Observations:**
  - Created `mocks/errors.ts` with `buildApiError`, overloaded `buildServerErrorResponse` (supporting both `buildServerErrorResponse(response, body?)` via `response.untyped(...)` on typed `openapi-msw` routes and `buildServerErrorResponse(body?)` on untyped routes), and `buildNetworkErrorResponse`.
  - Created `mocks/fixtures/auth.ts` with frozen `baseAuthUser` / `baseAuthTokens` defaults and pure `buildAuthUser` / `buildAuthTokens` builders.
  - Created `mocks/handlers/health.ts` (`GET /`) and `mocks/handlers/auth.ts` (all 9 `/auth/*` OpenAPI endpoints with shared `Authorization: Bearer <token>` guard on `GET /auth/me` and `POST /auth/logout`).

### SI-3 — Handler composition, `msw@2.15.0` server lifecycle, Vitest bootstrap & container verification
- **Status:** completed
- **Tests:** `npm test` (`vitest run` with `passWithNoTests: true`)
- **Observations:**
  - Installed Node-25-compatible `vitest@^4.1.12`, `@vitest/coverage-v8@^4.1.12`, `@vitejs/plugin-react@^5.2.0` (using Vite 8 built-in `resolve.tsconfigPaths: true`), `jsdom@^29.1.1`, `@testing-library/react@^16.3.3`, `@testing-library/dom@^10.4.2`, `@testing-library/jest-dom@^7.0.1`, `@testing-library/user-event@^14.6.15`, `@next/env@^16.5.0`, and `@types/node@^25.9.13`.
  - Added `test`, `test:watch`, and `test:cov` scripts to `next-frontend/package.json`, created `next-frontend/vitest.config.mts` and `next-frontend/vitest.setup.ts`, and ignored `coverage/**` in `next-frontend/eslint.config.mjs`.
  - Updated `next-frontend/AGENTS.md` and `.agents/skills/testing-guide-next-frontend/` to reflect Vitest + MSW wired status (Playwright `test:e2e` remains a separate bootstrap task).
