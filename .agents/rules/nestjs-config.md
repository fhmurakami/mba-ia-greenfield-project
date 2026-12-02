---
trigger: glob
globs: "nestjs-project/src/config/**, nestjs-project/.env*, nestjs-project/compose.yaml, nestjs-project/nest-cli.json"
paths:
  - "nestjs-project/src/config/**"
  - "nestjs-project/.env*"
  - "nestjs-project/compose.yaml"
  - "nestjs-project/nest-cli.json"
description: "Configuration namespaces, Joi environment validation, .env quoting and single source of truth, and Nest CLI build assets"
---

# Configuration & Environment Rules

## Adding or Changing an Environment Variable (Lockstep Checklist)

Whenever adding, renaming, or changing an environment variable, update all four places together:

1. **Typed Namespace (`src/config/*.config.ts`):** expose the value via `registerAs('<namespace>', () => ({ ... }))` using strict TypeScript / library types (for example, `NonNullable<JwtSignOptions['expiresIn']>` rather than raw `string`) so consumers never need `as` type assertions
2. **Startup Validation (`src/config/env.validation.ts`):** add a Joi rule validating type, format, bounds, and safe defaults (and cover new validation constraints in `src/config/env.validation.spec.ts`)
3. **Module Registration (`src/app.module.ts`):** add the namespace to `ConfigModule.forRoot({ load: [...] })` if introducing a new config file
4. **Template Sync (`nestjs-project/.env.example`):** document the variable with a safe development default

## `.env` File Formatting & Shell-Special Characters

- Quote any `.env` / `.env.example` value containing spaces or shell-special characters (`<`, `>`, `|`, `&`, `#`, quotes) so `dotenv` and shell tools parse the full string cleanly:
  ```dotenv
  # Wrong — unquoted spaces / angle brackets break shell-compatible parsers
  MAIL_FROM="StreamTube" <noreply@streamtube.com>

  # Correct — wrap the entire value in quotes
  MAIL_FROM='"StreamTube" <noreply@streamtube.com>'
  ```

## Container vs Host Defaults & Single Source of Truth

- **Container-to-container hosts (`DB_HOST`, `MAIL_HOST`, queue, storage):** always default to Docker Compose service names (`db`, `mailpit`) in `.env.example`, Joi schemas, and `registerAs` fallbacks — **never** `localhost` or `127.0.0.1`
- **Browser-facing URLs (`APP_URL` in local dev):** use the published host URL (`http://localhost:3000`) when clickable email links should open directly against the local API/frontend
- **No duplication in `compose.yaml`:** `nestjs-api` reads `.env` directly via the mounted `/home/node/app` volume — do **not** duplicate application environment variables under `environment:` or `env_file:` on `nestjs-api` in `compose.yaml`

## Nest CLI Build Assets (`nest-cli.json`)

- `tsc` / `nest build` only emits compiled `.ts` files to `dist/`. Any non-TypeScript runtime asset stored under `src/` (such as `.hbs` email templates or JSON fixtures) must be declared in `compilerOptions.assets` with `"watchAssets": true` in `nestjs-project/nest-cli.json` so it exists in `dist/` at runtime
