---
libs:
  "zod":
    version: "^4.6.7"
    context7_id: "/websites/zod_dev"
    fetched_at: "2026-12-26T15:49:50-03:00"
  "@t3-oss/env-nextjs":
    version: "^0.13.0"
    context7_id: "/t3-oss/t3-env"
    fetched_at: "2026-12-26T15:49:50-03:00"
  "@next/env":
    version: "16.5.0"
    context7_id: "/vercel/next.js"
    fetched_at: "2026-12-26T15:49:50-03:00"
sources_mtime:
  docs/decisions/technical-decisions-next-frontend-config-base.md: "2026-12-26 15:49:32.187146414 -0300"
---

# Library References

### zod

TypeScript-first schema validation library with static type inference and Standard Schema v1 compliance (`~standard`). `zod@4.6.7` is already present transitively in `next-frontend/node_modules` and exports both `"zod"` (`~5.36 KB` gzip) and `"zod/mini"` (`~1.88 KB` gzip). Context7 source: `/websites/zod_dev` (cross-checked against `next-frontend/node_modules/zod/index.d.ts`).

#### Core Validators & URL Validation (`z.url()`, `z.enum()`, `.default()`)

```ts
import * as z from "zod";

const nodeEnvSchema = z
  .enum(["development", "production", "test"])
  .default("development");

// Validates WHATWG-compatible URLs via `new URL()` (accepts http://localhost:3001, http://nestjs-api:3000, https://...)
const urlSchema = z.url();
```

- `z.url()` is a top-level validator in Zod v4 (replaces deprecated `z.string().url()` idiom, though `.url()` remains in classic compat).
- `.default(value)` returns the fallback when the input is `undefined` (pairs with `@t3-oss/env-nextjs`'s `emptyStringAsUndefined: true` so `VAR=""` triggers `.default(...)`).
- **Zod v4 `z.coerce` behavior:** all `z.coerce.*` schemas have input type `unknown` in v4 (was primitive in v3), and missing keys on `z.coerce.boolean()` / `z.coerce.number()` now fail unless `.default(...)` or `.optional()` is chained explicitly.

---

### @t3-oss/env-nextjs

Type-safe Next.js environment variable validation built on **Standard Schema v1** (supports Zod v4 and Valibot natively) using a runtime `Proxy` to isolate server-only variables from browser bundles. Context7 source: `/t3-oss/t3-env`.

#### Single-File Schema with `createEnv` (`server`, `client`, `shared`, `experimental__runtimeEnv`)

```ts
import { createEnv } from "@t3-oss/env-nextjs";
import * as z from "zod";

export const env = createEnv({
  shared: {
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
  },
  server: {
    API_URL: z.url().default("http://nestjs-api:3000"),
  },
  client: {
    NEXT_PUBLIC_APP_URL: z.url(),
  },
  // Next.js >= 13.4.4 (including 16.5.0): only client NEXT_PUBLIC_* vars need explicit static destructuring
  experimental__runtimeEnv: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  },
  // Treat "" in .env* as undefined so Zod .default() and required checks behave predictably
  emptyStringAsUndefined: true,
  // Escape hatch for secretless CI/Docker image builds when explicitly opted in
  skipValidation: Boolean(process.env.SKIP_ENV_VALIDATION),
});
```

Key options and guarantees:

- **`client` & `experimental__runtimeEnv`:** Every `client` key is statically enforced to start with `NEXT_PUBLIC_` and must be mapped via static property access (`process.env.NEXT_PUBLIC_*`) inside `experimental__runtimeEnv`; omitting a client key produces a compile-time TypeScript error.
- **`shared`:** Variables provided by build/runtime tooling available on both server and client without a `NEXT_PUBLIC_` prefix (e.g., `NODE_ENV`); exempt from the client prefix guard.
- **`emptyStringAsUndefined: true`:** Converts `""` values in `.env*` files to `undefined` before passing to Zod, preventing empty strings from bypassing `.default()` or failing `z.url()` unexpectedly when optional/defaulted.
- **`skipValidation`:** Skips validation when `true` (e.g., `Boolean(process.env.SKIP_ENV_VALIDATION)` during secretless Docker build passes).
- **Custom error handlers (`onValidationError`, `onInvalidAccess`):**
  - `onValidationError: (issues: StandardSchemaV1.Issue[]) => never` customizes validation failure logging and must throw to halt startup/build.
  - `onInvalidAccess: (variable: string) => never` fires at runtime if client code attempts to read a `server` variable from the `env` Proxy (`❌ Attempted to access a server-side environment variable on the client`).

---

### @next/env

Official Next.js environment variable loader (`@next/env@16.5.0`, already present transitively in `next-frontend/node_modules`) used internally by Next.js and exposed for standalone Node processes such as Vitest/Jest test runners and CLI scripts. Context7 source: `/vercel/next.js` (cross-checked against `next-frontend/node_modules/next/dist/docs/app/guides/environment-variables.md` and `instrumentation.md`).

#### Loading `.env*` in ESM Test Setup Files (`vitest.config.mts` / `setupFiles`)

`@next/env` is published as CommonJS. In native ES modules (`.mts`, `.mjs`, or ESM Vitest setup files), use the **default import** and destructure `loadEnvConfig` to avoid `SyntaxError: Named export 'loadEnvConfig' not found`:

```ts
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());
```

- Follows Next.js's exact lookup precedence: `process.env` → `.env.$(NODE_ENV).local` → `.env.local` (**skipped when `NODE_ENV === "test"`** for deterministic test runs) → `.env.$(NODE_ENV)` (e.g., `.env.test`) → `.env`.
- Supports `$VARIABLE` expansion inside `.env*` files automatically.

#### Server Startup Hook (`instrumentation.ts`) & Dynamic Reads under `cacheComponents: true`

- Root `instrumentation.ts` exports `register()`, called **once** when a new Next.js server instance boots and required to finish before requests are served; gate Node-only startup logic on `process.env.NEXT_RUNTIME === "nodejs"`.
- Under `cacheComponents: true` (`next.config.ts`), prerendering builds a static HTML App Shell; Server Components reading deployment-varying runtime server variables outside Route Handlers should read them after `await connection()` (from `"next/server"`), `await cookies()`, or `await headers()` inside a `<Suspense>` boundary so values are evaluated per request rather than frozen into the static shell.
