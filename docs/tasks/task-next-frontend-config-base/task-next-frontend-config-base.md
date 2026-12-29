---
kind: task
name: task-next-frontend-config-base
test_specs_aware: true
sources_mtime:
  docs/tasks/task-next-frontend-config-base/context.md: "2026-12-26 15:51:33.399134453 -0300"
  docs/tasks/task-next-frontend-config-base/library-refs.md: "2026-12-26 15:51:33.439134433 -0300"
  docs/decisions/technical-decisions-next-frontend-config-base.md: "2026-12-26 15:49:32.187146414 -0300"
  docs/decisions/technical-decisions-base-setup.md: "2026-12-16 10:06:41.364350836 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 10:06:41.361582897 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 10:06:41.364928161 -0300"
  .agents/skills/testing-guide-next-frontend/SKILL.md: "2026-12-24 15:59:11.310466798 -0300"
---

# Task — Frontend Environment Configuration & Validation Foundation (Next.js)

## Objective

Environment variable configuration and validation foundation for next-frontend (Next.js 16.5): schema validation library, NEXT_PUBLIC_* vs server-only boundary, domain namespace organization, build vs runtime validation lifecycle under cacheComponents, and baseline variable contract.

---

## Step Implementations

### SI-01 — Dependências e módulo central de configuração (`next-frontend/lib/config.ts`) (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-base/TD-01`, `TD-02`, `TD-03`, `TD-05`

**Description:** Declara as dependências diretas de validação e carregamento de ambiente em `next-frontend/package.json` e implementa o módulo único tipado `next-frontend/lib/config.ts` com separação `shared`/`server`/`client` via `@t3-oss/env-nextjs` + Zod v4.

**Technical actions:**

1. Instalar e fixar as dependências diretas `"zod": "^4.6.7"`, `"@t3-oss/env-nextjs": "^0.13.0"` e `"@next/env": "16.5.0"` em `next-frontend/package.json` executando `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm install zod@^4.6.7 @t3-oss/env-nextjs@^0.13.0 @next/env@16.5.0` (per `next-frontend-config-base/TD-01`, `TD-02`, `TD-04`).
2. Criar `next-frontend/lib/config.ts` definindo os schemas `sharedEnvSchema` (`NODE_ENV: z.enum(["development", "production", "test"]).default("development")`), `serverEnvSchema` (`API_URL: z.url().default("http://nestjs-api:3000")`) e `clientEnvSchema` (`NEXT_PUBLIC_APP_URL: z.url()`) byte-verbatim conforme `### Frontend Runtime → TD-01` (per `next-frontend-config-base/TD-01`, `TD-03`, `TD-05`).
3. Implementar `buildEnv(options?: { isServer?: boolean; skipValidation?: boolean })` usando `createEnv` de `@t3-oss/env-nextjs` com `experimental__runtimeEnv: { NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL }`, `emptyStringAsUndefined: true`, `skipValidation: options?.skipValidation ?? Boolean(process.env.SKIP_ENV_VALIDATION)`, exportando `export const env = buildEnv()` e `export type Env = typeof env` (per `next-frontend-config-base/TD-02`, `TD-03`).
4. Exportar em `next-frontend/lib/config.ts` os helpers de validação por estágio `validatePublicEnv(options?: { skipValidation?: boolean })` (valida `sharedEnvSchema` + `clientEnvSchema` com `emptyStringAsUndefined: true`, respeitando `SKIP_ENV_VALIDATION`), `validateServerEnv()` (valida o schema completo com `buildEnv({ isServer: true })`) e `getServerEnv()` (leitura server-side dinâmica compatível com `cacheComponents: true`) (per `next-frontend-config-base/TD-04`).

**Tests:** _(empty — Setup SI; smoke-gated by AC; behavior tests live in Migration + Verification SIs)_

**Dependencies:** —

**Acceptance criteria:**

- `next-frontend/package.json` declara `"zod"`, `"@t3-oss/env-nextjs"` e `"@next/env"` em `dependencies` e `package-lock.json` está atualizado.
- `next-frontend/lib/config.ts` exporta `sharedEnvSchema`, `serverEnvSchema`, `clientEnvSchema`, `buildEnv`, `env`, `Env`, `validatePublicEnv`, `validateServerEnv` e `getServerEnv`.
- `buildEnv({ isServer: true })` com `NEXT_PUBLIC_APP_URL="http://localhost:3001"` e `API_URL` ausente ou `""` resolve `NODE_ENV` para `"development"` (ou o valor de ambiente válido) e `API_URL` para `"http://nestjs-api:3000"`.
- Acessar `API_URL` sobre um objeto produzido por `buildEnv({ isServer: false })` lança erro de acesso inválido no cliente (`onInvalidAccess`).
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck` passa com código de saída `0`.

---

### SI-02 — Templates `.env.example` / `.env.test` e exceções em `next-frontend/.gitignore`

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-base/TD-05` → Migração row for `next-frontend/.gitignore`

**Description:** Libera o versionamento de `.env.example` e `.env.test` no `.gitignore` do frontend e cria os arquivos baseline de variáveis de ambiente alinhados à arquitetura BFF e à rede Docker Compose.

**Technical actions:**

1. Ler `next-frontend/.gitignore` e adicionar `!/.env.example` e `!/.env.test` imediatamente após a regra `.env*`, mantendo `.env`, `.env.local` e `.env.*.local` ignorados (per `next-frontend-config-base/TD-05`).
2. Criar `next-frontend/.env.example` com os defaults seguros de desenvolvimento (`NEXT_PUBLIC_APP_URL=http://localhost:3001` e `API_URL=http://nestjs-api:3000`) byte-verbatim conforme `### Frontend Runtime → TD-05 → Setup`, sem duplicar variáveis em `next-frontend/compose.yaml` (per `next-frontend-config-base/TD-05`).
3. Criar `next-frontend/.env.test` com os defaults determinísticos de teste (`NEXT_PUBLIC_APP_URL=http://localhost:3001` e `API_URL=http://nestjs-api:3000`) para carregamento automático pelo Next.js e por `@next/env` quando `NODE_ENV=test` (per `next-frontend-config-base/TD-04`, `TD-05`).

**Tests:** _(empty — git hygiene and env template loading verified via `git check-ignore` and SI-05 verification checks)_

**Dependencies:** SI-01

**Acceptance criteria:**

- `git check-ignore next-frontend/.env.example next-frontend/.env.test` retorna saída vazia (código `1`), confirmando que ambos são rastreáveis pelo Git.
- `git check-ignore next-frontend/.env next-frontend/.env.local` confirma que arquivos locais com possíveis segredos continuam ignorados.
- `next-frontend/.env.example` e `next-frontend/.env.test` contêm exatamente as chaves baseline `NEXT_PUBLIC_APP_URL=http://localhost:3001` e `API_URL=http://nestjs-api:3000`, sem `NEXT_PUBLIC_API_URL` nem segredos.
- `next-frontend/compose.yaml` permanece sem duplicação de `API_URL` ou `NEXT_PUBLIC_APP_URL` sob `environment:` ou `env_file:`.

---

### SI-03 — Ciclo de validação em dois estágios (`next.config.ts`, `instrumentation.ts` e `@next/env` loader)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-base/TD-04` → Setup & Migração row for `next-frontend/next.config.ts`

**Description:** Conecta a validação fail-fast em dois estágios (build-time público em `next.config.ts` e boot do servidor Node.js em `instrumentation.ts`) e expõe o loader `@next/env` compatível com CJS-in-ESM para scripts e futuros testes Vitest.

**Technical actions:**

1. Ler `next-frontend/next.config.ts` e invocar `validatePublicEnv()` durante o carregamento da configuração (respeitando `SKIP_ENV_VALIDATION`), preservando integralmente `cacheComponents: true`, `partialPrefetching: true` e `experimental.agentFeedback: true` (per `next-frontend-config-base/TD-04`).
2. Criar `next-frontend/instrumentation.ts` exportando `register()` que invoca `validateServerEnv()` apenas quando `process.env.NEXT_RUNTIME === "nodejs"`, byte-verbatim conforme `### Frontend Runtime → TD-04 → Setup` (per `next-frontend-config-base/TD-04`).
3. Criar `next-frontend/lib/config.env-loader.ts` utilizando default import CJS-in-ESM de `@next/env` (`import nextEnv from "@next/env"; const { loadEnvConfig } = nextEnv;`) e exportando `loadNextEnv(projectDir = process.cwd())` (per `next-frontend-config-base/TD-04`).

**Tests:** _(empty — build-time and startup lifecycle hooks verified by `next build` and runtime checks in SI-05)_

**Dependencies:** SI-01, SI-02

**Acceptance criteria:**

- `next-frontend/next.config.ts` executa `validatePublicEnv()` no carregamento e mantém `cacheComponents: true`, `partialPrefetching: true` e `experimental.agentFeedback: true`.
- `next-frontend/instrumentation.ts` exporta `register()`, aciona `validateServerEnv()` quando `process.env.NEXT_RUNTIME === "nodejs"` e não executa validação quando `NEXT_RUNTIME` possui outro valor ou está ausente.
- `next-frontend/lib/config.env-loader.ts` carrega `.env.test` quando `NODE_ENV="test"` sem erro de importação ESM (`SyntaxError: Named export 'loadEnvConfig' not found`) e ignora `.env.local`.
- Executar `docker compose -f next-frontend/compose.yaml exec -T next-frontend env NEXT_PUBLIC_APP_URL=http://localhost:3001 npm run build` conclui com código de saída `0`.
- Executar `docker compose -f next-frontend/compose.yaml exec -T next-frontend env NEXT_PUBLIC_APP_URL=not-a-url npm run build` falha antes de produzir o bundle com erro de validação de `NEXT_PUBLIC_APP_URL`.

---

### SI-04 — Alinhamento da documentação operacional em `next-frontend/AGENTS.md`

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-base/TD-05` → Migração row for `next-frontend/AGENTS.md`

**Description:** Alinha as referências ilustrativas de variáveis de ambiente em `next-frontend/AGENTS.md` ao contrato BFF-first decidido (`API_URL` server-only e `NEXT_PUBLIC_APP_URL` público) e às exceções de `.gitignore`.

**Technical actions:**

1. Ler `next-frontend/AGENTS.md` preservando integralmente os blocos auto-gerenciados `<!-- BEGIN:nextjs-agent-rules -->`, `<!-- BEGIN:nextjs-agent-upgrade -->` e `<!-- BEGIN:nextjs-agent-feedback -->`.
2. Atualizar as seções `## Development Environment & Environment Variables` e `### Critical Environment Variables & Networking` em `next-frontend/AGENTS.md` substituindo os exemplos ilustrativos de `NEXT_PUBLIC_API_URL` pelo contrato baseline decidido (`API_URL=http://nestjs-api:3000` server-only, `NEXT_PUBLIC_APP_URL=http://localhost:3001` público, `!/.env.example` + `!/.env.test` no `.gitignore`, e `NEXT_PUBLIC_STORAGE_URL` anotado como adição futura da Fase 03) (per `next-frontend-config-base/TD-05`).

**Tests:** _(empty — documentation-only migration verified via grep and lint/typecheck)_

**Dependencies:** SI-02, SI-03

**Acceptance criteria:**

- `next-frontend/AGENTS.md` não apresenta mais `NEXT_PUBLIC_API_URL` como variável pública ativa do baseline de configuração.
- `next-frontend/AGENTS.md` documenta `API_URL` como server-only (`http://nestjs-api:3000`), `NEXT_PUBLIC_APP_URL` como pública (`http://localhost:3001`), `.env.example` e `.env.test` como arquivos versionados, e `NEXT_PUBLIC_STORAGE_URL` como variável prevista para a Fase 03.
- Os três blocos `<!-- BEGIN:nextjs-agent-* --> ... <!-- END:nextjs-agent-* -->` no topo de `next-frontend/AGENTS.md` permanecem intactos.

---

### SI-05 — Verificação de contrato, build-time guards e regressão no container (Verification)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-base/TD-01`..`TD-05` → Verificação

**Description:** Valida de ponta a ponta os contratos de schema, isolamento `Proxy` client/server, `emptyStringAsUndefined`, `SKIP_ENV_VALIDATION`, carregamento via `@next/env`, hook `instrumentation.ts` e gates de qualidade (`typecheck`, `lint`, `build`) dentro do container `next-frontend`, sem instalar Vitest ad hoc enquanto o bootstrap de testes permanece pendente (per `next-frontend/AGENTS.md`).

**Technical actions:**

1. Executar verificações de runtime em Node 25 dentro do container `next-frontend` exercitando `next-frontend/lib/config.ts` (`buildEnv`, `validatePublicEnv`, `validateServerEnv`, `getServerEnv`), `next-frontend/instrumentation.ts` (`register()` com e sem `NEXT_RUNTIME="nodejs"`) e `next-frontend/lib/config.env-loader.ts` (`loadNextEnv()` com `NODE_ENV="test"` carregando `.env.test`) (per `next-frontend-config-base/TD-01`..`TD-05`).
2. Verificar os guards de build-time dentro do container `next-frontend`: `npm run build` com `NEXT_PUBLIC_APP_URL=http://localhost:3001` (sucesso), com `NEXT_PUBLIC_APP_URL=not-a-url` (falha fail-fast) e com `SKIP_ENV_VALIDATION=1` sem `NEXT_PUBLIC_APP_URL` (sucesso no escape hatch de CI/Docker) (per `next-frontend-config-base/TD-02`, `TD-04`).
3. Executar a sequência completa de gates de qualidade no container `next-frontend`: `npx --no-install next typegen`, `npm run typecheck`, `npm run lint` e `npm run build` (per `next-frontend/AGENTS.md`).
4. Registrar no handoff da task que a suíte Vitest formal `next-frontend/lib/__tests__/config.spec.ts` permanece diferida para a task dedicada de bootstrap Vitest/MSW (conforme `next-frontend/AGENTS.md` § "Status (bootstrap pending)"), evitando a introdução de imports de `"vitest"` antes de sua instalação.

**Tests:** _(empty — Vitest bootstrap pending per `next-frontend/AGENTS.md`; all TD-01..TD-05 runtime, build-time, and git-hygiene contracts are verified via container checks in the ACs below)_

**Dependencies:** SI-01, SI-02, SI-03, SI-04

**Acceptance criteria:**

- Verificação runtime no container confirma que `buildEnv({ isServer: true })` aplica defaults (`NODE_ENV`, `API_URL="http://nestjs-api:3000"`), trata `""` como `undefined` (`emptyStringAsUndefined: true`) e rejeita URLs malformadas em `API_URL` e `NEXT_PUBLIC_APP_URL`.
- Verificação runtime no container confirma que acessar `API_URL` via `buildEnv({ isServer: false })` lança erro de acesso inválido no cliente (`onInvalidAccess`).
- Verificação runtime no container confirma que `register()` em `instrumentation.ts` valida quando `NEXT_RUNTIME="nodejs"` e ignora outros runtimes, e que `loadNextEnv()` carrega `NEXT_PUBLIC_APP_URL=http://localhost:3001` e `API_URL=http://nestjs-api:3000` de `.env.test` quando `NODE_ENV="test"`.
- `npm run build` no container passa com `NEXT_PUBLIC_APP_URL=http://localhost:3001`, passa com `SKIP_ENV_VALIDATION=1` sem `NEXT_PUBLIC_APP_URL`, e falha imediatamente quando `NEXT_PUBLIC_APP_URL=not-a-url`.
- `npx --no-install next typegen`, `npm run typecheck` e `npm run lint` passam com `0` erros/warnings dentro do container `next-frontend`.

---

## Technical Specifications

### Frontend Runtime

#### next-frontend-config-base/TD-01 — Environment Variable Schema Validation Library

**Pattern:** Adota **Zod v4** (`zod`, `^4.6.7`, compatível com Standard Schema v1) como biblioteca direta em `next-frontend/package.json` para validação em runtime e inferência estática de tipos (`z.infer`) das variáveis de ambiente do frontend (`~5.36 KB` gzip / `~1.88 KB` via `"zod/mini"`), servindo como fonte única de verdade de schemas em `next-frontend/` sem acoplamento a `joi` ou `class-validator` do backend (cujos DTOs cruzam camadas via `openapi-typescript` conforme `openapi-docs-nestjs/TD-05`).

**Setup:**

```ts
// next-frontend/lib/config.ts
export const sharedEnvSchema = {
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
};
export const serverEnvSchema = {
  API_URL: z.url().default("http://nestjs-api:3000"),
};
export const clientEnvSchema = {
  NEXT_PUBLIC_APP_URL: z.url(),
};
```

**Aplicação:** aplica-se globalmente à validação de variáveis de ambiente em `next-frontend/lib/config.ts` e estabelece `zod` v4 como validador Standard Schema v1 reutilizável por futuros Route Handlers (`next-frontend/app/api/**/route.ts`) e formulários Client Component (`next-frontend/components/<feature>/*.tsx`).

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/package.json` | `zod@4.6.7` presente apenas transitivamente em `node_modules/` | Declarar `"zod": "^4.6.7"` explicitamente em `dependencies` | SI-01 |

**Verificação:**

- **Unit:** testes unitários em `next-frontend/lib/__tests__/config.spec.ts` validando parsing de URLs válidas (`z.url()`), enum `NODE_ENV` (`development | production | test`), aplicação de `.default(...)` e rejeição com erro descritivo para URLs malformadas ou valores fora do enum.
- **Integration:** _Não aplicável isoladamente (validação pura de schema em memória, sem I/O HTTP)._
- **E2E:** _Não aplicável isoladamente (nenhuma superfície visual nova)._
- **Regression guards:** `npm run typecheck`, `npm run lint` e `npm run build` no container `next-frontend` continuam passando sem erros.

#### next-frontend-config-base/TD-02 — Configuration Wrapper & `NEXT_PUBLIC_*` vs Server-Only Boundary

**Pattern:** Utiliza `@t3-oss/env-nextjs` (`createEnv`) apoiado em Standard Schema v1 (`zod` v4) para declarar separadamente `server`, `client` (com prefixo `NEXT_PUBLIC_` imposto em tempo de compilação), `shared` (`NODE_ENV`) e `experimental__runtimeEnv` (destructuring estático explícito `process.env.NEXT_PUBLIC_*` exigido pelo inliner AST do Next.js `16.5.0`), expondo um objeto `env` protegido por `Proxy` com `emptyStringAsUndefined: true` e `skipValidation: Boolean(process.env.SKIP_ENV_VALIDATION)`.

**Setup:**

```ts
// next-frontend/lib/config.ts
export function buildEnv(options?: { isServer?: boolean; skipValidation?: boolean }) {
  return createEnv({
    shared: sharedEnvSchema,
    server: serverEnvSchema,
    client: clientEnvSchema,
    experimental__runtimeEnv: {
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    },
    emptyStringAsUndefined: true,
    isServer: options?.isServer,
    skipValidation: options?.skipValidation ?? Boolean(process.env.SKIP_ENV_VALIDATION),
  });
}
export const env = buildEnv();
```

**Aplicação:** aplica-se a todos os consumidores de variáveis de ambiente em `next-frontend/` — Server Components (`next-frontend/app/**`), BFF Route Handlers (`next-frontend/app/api/**/route.ts`) e Client Components (`next-frontend/components/**`) — proibindo leituras avulsas de `process.env.*` fora de `next-frontend/lib/config.ts`, `next-frontend/next.config.ts` e `next-frontend/instrumentation.ts`.

**Migração:**

_No existing files require refactor — Setup SI is the only application of this pattern in the current phase._

**Verificação:**

- **Unit:** `next-frontend/lib/__tests__/config.spec.ts` verifica que `emptyStringAsUndefined: true` converte `""` em `undefined` (acionando defaults ou erro de campo obrigatório), `skipValidation: true` contorna validação quando `SKIP_ENV_VALIDATION` está ativo, e o acesso a `env.API_URL` com `isServer: false` dispara erro de acesso inválido no cliente (`onInvalidAccess`).
- **Integration:** _Coberto nas futuras tasks de cliente HTTP BFF e MSW que consumirão `env.API_URL`._
- **E2E:** _Não aplicável (sem nova rota ou tela de UI)._
- **Regression guards:** `npx --no-install next typegen` e `npm run typecheck` falham em compilação caso uma chave `client` seja adicionada sem prefixo `NEXT_PUBLIC_` ou omitida de `experimental__runtimeEnv`.

#### next-frontend-config-base/TD-03 — Configuration Organization & Namespace Structure

**Pattern:** Centraliza toda a definição de schemas (`shared`, `server`, `client`), o mapeamento estático `experimental__runtimeEnv`, os helpers de validação por estágio e o objeto tipado `env` em um único módulo flat `next-frontend/lib/config.ts` importado via alias `@/lib/config`, mantendo a superfície enxuta enquanto o conjunto de variáveis do frontend é compacto.

**Setup:**

```ts
// next-frontend/lib/config.ts
export const env = buildEnv();
export type Env = typeof env;
```

**Aplicação:** aplica-se como ponto único de importação (`@/lib/config`) para qualquer leitura de configuração em `next-frontend/app/**`, `next-frontend/components/**`, `next-frontend/lib/api/**` e `next-frontend/mocks/**`.

**Migração:**

_No existing files require refactor — Setup SI is the only application of this pattern in the current phase._

**Verificação:**

- **Unit:** `next-frontend/lib/__tests__/config.spec.ts` importa `@/lib/config` e valida a superfície tipada exportada (`env.NODE_ENV`, `env.API_URL`, `env.NEXT_PUBLIC_APP_URL`).
- **Integration:** _Não aplicável._
- **E2E:** _Não aplicável._
- **Regression guards:** `npm run lint` e `npm run typecheck` garantem resolução limpa do alias `@/lib/config` via `tsconfig.json`.

#### next-frontend-config-base/TD-04 — Build-Time vs Runtime Validation Lifecycle & Non-Next Env Loading

**Pattern:** Implementa validação fail-fast em dois estágios compatível com `cacheComponents: true`: (1) `next-frontend/next.config.ts` invoca `validatePublicEnv()` para validar `clientEnvSchema` + `sharedEnvSchema` durante `next dev` / `next build` (impedindo bundles client com `NEXT_PUBLIC_*` ausente/inválido sem exigir segredos runtime de servidor em builds CI/Docker com `SKIP_ENV_VALIDATION`); (2) `next-frontend/instrumentation.ts` (`register()` quando `process.env.NEXT_RUNTIME === "nodejs"`) valida o schema completo (`buildEnv()`) uma única vez no boot do servidor Node.js antes de aceitar tráfego, enquanto leituras dinâmicas no servidor usam `getServerEnv()` (ou `env` após `await connection()` / `cookies()` / `headers()`) e processos fora do Next.js (Vitest) carregam `.env*` via `loadEnvConfig(process.cwd())` de `@next/env`.

**Setup:**

```ts
// next-frontend/instrumentation.ts
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    validateServerEnv();
  }
}

// next-frontend/lib/config.env-loader.ts (executado no setup do Vitest / scripts fora do Next)
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
export function loadNextEnv(projectDir = process.cwd()) {
  return loadEnvConfig(projectDir);
}
```

**Aplicação:** aplica-se ao ciclo de build (`next-frontend/next.config.ts`), ao boot do servidor Node.js (`next-frontend/instrumentation.ts`), às leituras server-side dinâmicas em RSCs/Route Handlers sob `cacheComponents: true`, e ao carregamento de `.env.test` / `.env` em suítes Vitest (`next-frontend/vitest.setup.ts` / `lib/__tests__/*.spec.ts`).

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/next.config.ts` | Exporta `nextConfig` (`cacheComponents: true`, `partialPrefetching: true`) sem validar `NEXT_PUBLIC_*` | Invocar `validatePublicEnv()` no carregamento de `next.config.ts` (respeitando `SKIP_ENV_VALIDATION`) | SI-03 |

**Verificação:**

- **Unit:** testes em `next-frontend/lib/__tests__/config.spec.ts` cobrindo `validatePublicEnv()` (falha quando `NEXT_PUBLIC_APP_URL` está ausente/inválida mesmo sem variáveis de servidor), `validateServerEnv()` / `register()` (valida `server` + `client` quando `NEXT_RUNTIME === "nodejs"` e ignora outros runtimes) e `loadNextEnv()` via default import CJS-in-ESM de `@next/env`.
- **Integration:** _Coberto quando o runner Vitest + MSW for conectado às rotas BFF._
- **E2E:** _Não aplicável._
- **Regression guards:** `npm run build` dentro do container `next-frontend` conclui com sucesso usando os defaults documentados em `.env.example` / `.env.test` e falha imediatamente se `NEXT_PUBLIC_APP_URL` contiver URL inválida.

#### next-frontend-config-base/TD-05 — Baseline Environment Variable Set & API URL Exposure

**Pattern:** Estabelece o contrato baseline enxuto alinhado à arquitetura BFF (`Components → /api/* → API_URL`): `NODE_ENV` (`development | production | test`, default `"development"` em `shared`), `API_URL` estritamente server-only (default `"http://nestjs-api:3000"` usando o nome de serviço Docker Compose) e `NEXT_PUBLIC_APP_URL` público (`"http://localhost:3001"` nos templates `.env.example` e `.env.test`), mantendo o backend NestJS inacessível a partir da config pública de Client Components e postergando URLs públicas de mídia/upload (`NEXT_PUBLIC_STORAGE_URL` / `NEXT_PUBLIC_API_URL`) até a Fase 03.

**Setup:**

```dotenv
# next-frontend/.env.example
# Application (Browser-inlined at build time)
NEXT_PUBLIC_APP_URL=http://localhost:3001

# Backend Upstream (Server-only — BFF Route Handlers & RSCs inside Docker network)
API_URL=http://nestjs-api:3000
```

**Aplicação:** aplica-se a `next-frontend/lib/config.ts`, aos arquivos versionados `next-frontend/.env.example` e `next-frontend/.env.test` (liberados em `next-frontend/.gitignore` via `!.env.example` e `!.env.test`), e à documentação operacional em `next-frontend/AGENTS.md`.

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/.gitignore` | Ignora `.env*` sem exceções, bloqueando o versionamento de `.env.example` e `.env.test` | Adicionar `!/.env.example` e `!/.env.test` logo após `.env*` | SI-02 |
| `next-frontend/AGENTS.md` | Cita `NEXT_PUBLIC_API_URL` como variável pública baseline ilustrativa | Alinhar exemplos de env vars com o baseline decidido (`API_URL` server-only + `NEXT_PUBLIC_APP_URL` público, indicando `NEXT_PUBLIC_STORAGE_URL` como adição futura da Fase 03) | SI-04 |

**Verificação:**

- **Unit:** `next-frontend/lib/__tests__/config.spec.ts` verifica que `API_URL` assume default `"http://nestjs-api:3000"` no servidor, permanece inacessível quando `isServer: false`, e `NEXT_PUBLIC_APP_URL` aceita `"http://localhost:3001"` carregado de `.env.test` via `@next/env`.
- **Integration:** _Não aplicável nesta task._
- **E2E:** _Não aplicável nesta task._
- **Regression guards:** `git check-ignore` confirma que `next-frontend/.env.example` e `next-frontend/.env.test` são rastreáveis pelo Git enquanto `next-frontend/.env` e `next-frontend/.env.local` permanecem ignorados.

---

## Dependency Map

SI-01 (root — Setup: dependencies + `next-frontend/lib/config.ts`)
└── SI-02 — depends on SI-01 (`.env.example`, `.env.test` and `.gitignore` align with baseline schema)
    └── SI-03 — depends on SI-01, SI-02 (two-stage validation hooks need `lib/config.ts` and `.env.test`)
        └── SI-04 — depends on SI-02, SI-03 (`next-frontend/AGENTS.md` documents finalized env files and lifecycle)
            └── SI-05 — depends on SI-01, SI-02, SI-03, SI-04 (end-to-end runtime, build-time, and regression verification)

---

## Deliverables

- [ ] SI-01 — Dependências e módulo central de configuração (`next-frontend/lib/config.ts`) (Setup)
- [ ] SI-02 — Templates `.env.example` / `.env.test` e exceções em `next-frontend/.gitignore`
- [ ] SI-03 — Ciclo de validação em dois estágios (`next.config.ts`, `instrumentation.ts` e `@next/env` loader)
- [ ] SI-04 — Alinhamento da documentação operacional em `next-frontend/AGENTS.md`
- [ ] SI-05 — Verificação de contrato, build-time guards e regressão no container (Verification)

**Full test suites:**

- [ ] Type/compilation checks pass (`docker compose -f next-frontend/compose.yaml exec -T next-frontend npx --no-install next typegen && docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck`)
- [ ] Lint passes cleanly (`docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run lint`)
- [ ] Project builds successfully (`docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run build`)
- [ ] Frontend Vitest unit suite (`next-frontend/lib/__tests__/config.spec.ts`) — _bootstrap pending per `next-frontend/AGENTS.md` (deferred to the dedicated Vitest/MSW bootstrap task; contracts verified via SI-05 container checks)_
