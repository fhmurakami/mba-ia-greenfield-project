# task-next-frontend-openapi-typing — Progress

**Status:** completed
**SIs:** 5/5 completed

### SI-01 — Cópia local `next-frontend/openapi.json`, script container-native `api:types` e gate de paridade/drift (Setup)
- **Status:** completed
- **Tests:** no tests
- **Observations:** none

### SI-02 — Dependências runtime e camada de contratos compartilhados (`next-frontend/lib/api/contracts.ts` e `next-frontend/lib/api/bff-schema.ts`) (Setup)
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Verified exact installed versions (`openapi-fetch@0.17.0`, `server-only@0.0.1`) and `.d.ts` signatures against Context7 (`library-refs.md`).
  - Pre-existing out-of-scope peer-dependency warnings (`ERESOLVE overriding peer dependency`) appear during `npm install` between `eslint@10.16.0` and `eslint-config-next@16.5.0`'s transitive `eslint-plugin-*` packages; `npm run lint` passes cleanly (`0` errors, `0` warnings).

### SI-03 — Clientes HTTP tipados com isolamento server/client (`next-frontend/lib/api/nest-client.ts` e `next-frontend/lib/api/bff-client.ts`) (Setup)
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Plan snippet in `TD-04 → Setup` used object-literal spread (`{ Authorization: ..., ...init?.headers }`); implemented header merging via `new Headers(init.headers)` inside `buildNestHeaders` so all three `HeadersInit` shapes (`Headers`, `[string, string][]`, and `Record<string, string>`) work at runtime and compile cleanly against `openapi-fetch`'s `HeadersOptions` under `strict: true`, preserving the exact `createNestClient` signature and header precedence.

### SI-04 — Factories MSW tipadas por schema (`openapi-msw` e `msw` em `next-frontend/mocks/`) (Setup)
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Verified exact installed versions (`openapi-msw@2.1.1`, `msw@2.15.0`, satisfying `peerDependencies.msw: "^2.10.5 || ^3.0.0"`) and `.d.ts` signatures against Context7 (`library-refs.md`).

### SI-05 — Alinhamento de `next-frontend/AGENTS.md` e verificação integrada container-native (Migration & Verification)
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Verified via temporary `"use client"` route probe that Turbopack (`next build`) rejects importing `@/lib/api/nest-client` at compile time with `'server-only' cannot be imported from a Client Component module`, then removed the temporary probe and re-ran `next typegen`, `typecheck`, `lint`, and `build` cleanly.
