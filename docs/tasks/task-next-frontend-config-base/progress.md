# task-next-frontend-config-base — Progress

**Status:** completed
**SIs:** 5/5 completed

### SI-01 — Dependências e módulo central de configuração (`next-frontend/lib/config.ts`) (Setup)
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - `@t3-oss/env-nextjs@0.13.11` requires `shared` keys (`NODE_ENV`) alongside `client` keys (`NEXT_PUBLIC_APP_URL`) in `experimental__runtimeEnv` per its `.d.ts`; both were mapped via static `process.env.*` access.
  - Smoke checks in `next-frontend` container (`npm run typecheck` + Node 25 runtime check for defaults, empty-string handling, and `isServer: false` Proxy rejection on `API_URL`) passed.

### SI-02 — Templates `.env.example` / `.env.test` e exceções em `next-frontend/.gitignore`
- **Status:** completed
- **Tests:** no tests
- **Observations:** none

### SI-03 — Ciclo de validação em dois estágios (`next.config.ts`, `instrumentation.ts` e `@next/env` loader)
- **Status:** completed
- **Tests:** no tests
- **Observations:** none

### SI-04 — Alinhamento da documentação operacional em `next-frontend/AGENTS.md`
- **Status:** completed
- **Tests:** no tests
- **Observations:** none

### SI-05 — Verificação de contrato, build-time guards e regressão no container (Verification)
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - All 7 Node 25 runtime contract groups (`buildEnv`, `validatePublicEnv`, `validateServerEnv`, `getServerEnv`, client `Proxy` `onInvalidAccess`, `instrumentation.ts` `register()` gated by `NEXT_RUNTIME === "nodejs"`, and `loadNextEnv()` loading `.env.test` under `NODE_ENV="test"`), all 3 build guards (`NEXT_PUBLIC_APP_URL=http://localhost:3001`, `SKIP_ENV_VALIDATION=1`, invalid `NEXT_PUBLIC_APP_URL=not-a-url`), and quality gates (`next typegen`, `typecheck`, `lint`, `build`) passed in the `next-frontend` container.
  - Formal Vitest unit suite `next-frontend/lib/__tests__/config.spec.ts` remains deferred to the dedicated Vitest/MSW bootstrap task per `next-frontend/AGENTS.md` (bootstrap pending).
