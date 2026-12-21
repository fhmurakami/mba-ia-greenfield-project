# task-openapi-docs-nestjs — Progress

**Status:** in_progress
**SIs:** 7/7 completed

### SI-1 — Infra: Instalar `@nestjs/swagger` e configurar CLI plugin + transformer `ts-jest`
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Installed `@nestjs/swagger@^11.0.0` explicitly (latest v12 requires `@nestjs/common@^12.0.0`, while project uses NestJS 11).
  - Host environment provides `docker-compose` v1.29.2 rather than the `docker compose` v2 plugin.

### SI-2 — Configurar política de exposição de OpenAPI via `@nestjs/config` + Joi
- **Status:** completed
- **Tests:** 40 passing
- **Observations:** none

### SI-3 — Extrair DTOs de resposta e anotar controllers com metadados OpenAPI
- **Status:** completed
- **Tests:** no tests
- **Observations:** none

### SI-4 — Configurar `SwaggerModule` no bootstrap compartilhado e expor `/docs`, `/docs-json` e `/docs-yaml`
- **Status:** completed
- **Tests:** 6 passing
- **Observations:**
  - Added `test/tsconfig.e2e.json` (`module: "commonjs"`, `moduleResolution: "node"`, `isolatedModules: false`) and wired it in `test/jest-e2e.json` (and bumped `test/swagger-plugin.transformer.js` version to 3) so `ts-jest` creates a full multi-file `ts.Program` and `@nestjs/swagger/plugin` resolves imported response DTOs and `classValidatorShim` constraints during E2E runs without `TS151002` warnings.

### SI-5 — Exportar `openapi.json` e configurar geração de tipos com `openapi-typescript` no `next-frontend`
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - `openapi:generate` runs `nest build && node dist/scripts/generate-openapi.js` so the generated `openapi.json` always includes `@nestjs/swagger` CLI plugin metadata (response DTOs and `classValidatorShim` constraints), which `ts-node` alone would omit.
  - Verified byte-for-byte determinism across repeated runs of `openapi:generate` and `api:types`.

### SI-6 (amendment of SI-3) — Enriquecer DTOs, controllers e `DocumentBuilder` com metadados OpenAPI explícitos
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Added `@ApiUnauthorizedResponse` (`401` with `INVALID_TOKEN` / `TOKEN_EXPIRED` examples) to `GET /auth/confirm-email` and `POST /auth/reset-password` to match `AuthService` runtime exceptions.
  - No CLI plugin options were changed in `nest-cli.json`, so `test/swagger-plugin.transformer.js` remains aligned without needing a version bump.

### SI-7 (amendment of SI-4, SI-5) — Expandir asserções E2E do contrato OpenAPI e regenerar `openapi.json` e `schema.d.ts`
- **Status:** completed
- **Tests:** 7 passing
- **Observations:**
  - Verified byte-for-byte determinism across repeated runs of `openapi:generate` and `api:types` (identical SHA-256 digests for `nestjs-project/openapi.json` and `next-frontend/lib/api/schema.d.ts`).
