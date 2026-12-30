---
kind: task
name: task-next-frontend-openapi-typing
test_specs_aware: true
sources_mtime:
  docs/tasks/task-next-frontend-openapi-typing/context.md: "2026-12-27 23:25:11.577706632 -0300"
  docs/tasks/task-next-frontend-openapi-typing/library-refs.md: "2026-12-27 23:25:11.552015041 -0300"
  docs/decisions/technical-decisions-next-frontend-openapi-typing.md: "2026-12-27 23:23:51.617504844 -0300"
  docs/decisions/technical-decisions-next-frontend-config-base.md: "2026-12-26 15:49:32.187146414 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-24 15:14:26.017019419 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 10:06:41.364928161 -0300"
  .agents/skills/testing-guide-next-frontend/SKILL.md: "2026-12-24 15:59:11.310466798 -0300"
---

# Task — Frontend OpenAPI Consumption, BFF Typing & MSW Contract Integration (Next.js)

## Objective

OpenAPI contract consumption architecture for next-frontend (Next.js 16.5): local openapi.json copy for Docker isolation, codegen and typed HTTP client tooling, build-time vs committed artifact lifecycle, BFF Route Handler to component (RSC & Client) type propagation, server/client transport split, and schema-driven MSW mocking.

---

## Step Implementations

### SI-01 — Cópia local `next-frontend/openapi.json`, script container-native `api:types` e gate de paridade/drift (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-openapi-typing/TD-01` → Setup & Migração row for `next-frontend/package.json`

**Description:** Sincroniza a cópia local versionada `next-frontend/openapi.json` a partir de `nestjs-project/openapi.json` e torna a geração e validação de tipos OpenAPI (`lib/api/schema.d.ts`) 100% container-native dentro de `next-frontend`.

**Technical actions:**

1. Copiar `nestjs-project/openapi.json` para `next-frontend/openapi.json` para que o contrato OpenAPI 3.0 resida dentro do bind mount `.:/home/node/app` do container `next-frontend` e seja rastreado pelo Git (per `next-frontend-openapi-typing/TD-02`, `openapi-docs-nestjs/TD-05`).
2. Atualizar `next-frontend/package.json` alterando `"api:types"` de `"openapi-typescript ../nestjs-project/openapi.json -o ./lib/api/schema.d.ts"` para `"openapi-typescript ./openapi.json -o ./lib/api/schema.d.ts"` e adicionando `"api:check": "openapi-typescript ./openapi.json -o ./lib/api/schema.d.ts"` para uso em verificações locais/CI seguidas de `git diff --exit-code` (per `next-frontend-openapi-typing/TD-01`, `TD-02`).
3. Executar `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run api:types` para regenerar `next-frontend/lib/api/schema.d.ts` dentro do container a partir de `./openapi.json` (per `next-frontend-openapi-typing/TD-01`, `TD-02`).

**Tests:** _(empty — Setup SI; smoke-gated by AC; behavior tests live in Migration + Verification SIs)_

**Dependencies:** —

**Acceptance criteria:**

- `cmp -s nestjs-project/openapi.json next-frontend/openapi.json` retorna código de saída `0`, confirmando paridade byte-a-byte entre o produtor NestJS e a cópia local do frontend.
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run api:types` executa com sucesso dentro do container (código `0`) sem acesso ao filesystem fora de `next-frontend/`.
- Após rodar `npm run api:types` no container, `git diff --exit-code next-frontend/lib/api/schema.d.ts` retorna código `0` (zero drift não commitado).
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck` conclui com código `0`.

---

### SI-02 — Dependências runtime e camada de contratos compartilhados (`next-frontend/lib/api/contracts.ts` e `next-frontend/lib/api/bff-schema.ts`) (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-openapi-typing/TD-01`, `TD-03`, `TD-04`

**Description:** Instala `openapi-fetch` e `server-only` em `next-frontend/package.json` e estabelece o barrel único de tipos de domínio (`lib/api/contracts.ts`) e o mapa derivado de rotas BFF (`lib/api/bff-schema.ts`) sem duplicar DTOs nem emitir JavaScript em runtime.

**Technical actions:**

1. Instalar `"openapi-fetch": "^0.17.0"` e `"server-only"` em `dependencies` de `next-frontend/package.json` executando `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm install openapi-fetch@^0.17.0 server-only` (per `next-frontend-openapi-typing/TD-01`, `TD-04`).
2. Criar `next-frontend/lib/api/contracts.ts` usando exclusivamente declarações `export type` extraídas de `./schema` (`paths`, `operations`, `components`), exportando `paths`, `operations`, `components`, `ApiError = components["schemas"]["ErrorResponseDto"]` (`{ statusCode, error, message }`) e os aliases nomeados dos schemas atuais (`RegisterDto`, `LoginDto`, `AuthUserResponseDto`, `AuthTokensResponseDto`, `RefreshTokenDto`, `ResendConfirmationDto`, `ForgotPasswordDto`, `ResetPasswordDto`) byte-verbatim conforme `### Frontend Runtime → TD-03 → Setup` (per `next-frontend-openapi-typing/TD-03`, `auth-backend/TD-07`).
3. Criar `next-frontend/lib/api/bff-schema.ts` exportando `BffPassthroughPath<P extends keyof paths> = paths[P]`, helpers utilitários `export type` para modelar respostas/erros `ApiError` em endpoints adaptados pelo BFF (ex.: rotas que convertem `access_token` e `refresh_token` em cookies `httpOnly` em vez de retorná-los no JSON ao navegador) e o mapa derivado `export type BffPaths = Record<string, never>` a ser populado rota a rota conforme `app/api/**/route.ts` forem adicionados (per `next-frontend-openapi-typing/TD-03`).

**Tests:** _(empty — Setup SI; smoke-gated by AC; behavior tests live in Migration + Verification SIs)_

**Dependencies:** SI-01

**Acceptance criteria:**

- `next-frontend/package.json` declara `"openapi-fetch"` e `"server-only"` em `dependencies` e `next-frontend/package-lock.json` está sincronizado.
- `next-frontend/lib/api/contracts.ts` reexporta `ApiError` (`{ statusCode: number; error: string; message: string | string[] }`) e todos os DTOs de domínio atuais diretamente de `./schema`, sem definir interfaces DTO manuais paralelas e sem código executável em runtime.
- `next-frontend/lib/api/bff-schema.ts` exporta `BffPaths` e `BffPassthroughPath` compatíveis com `createClient<BffPaths>()` e `createOpenApiHttp<BffPaths>()`, rejeitando em tempo de compilação qualquer caminho `/api/*` não registrado em `BffPaths`.
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck` e `npm run lint` concluem com código `0`.

---

### SI-03 — Clientes HTTP tipados com isolamento server/client (`next-frontend/lib/api/nest-client.ts` e `next-frontend/lib/api/bff-client.ts`) (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-openapi-typing/TD-01`, `TD-04` → Setup

**Description:** Implementa o cliente upstream server-only (`lib/api/nest-client.ts` sobre `env.API_URL`) compartilhado por BFF Route Handlers e RSCs sob `cacheComponents: true`, e o cliente same-origin browser-safe (`lib/api/bff-client.ts` sobre `/api`) para Client Components.

**Technical actions:**

1. Criar `next-frontend/lib/api/nest-client.ts` iniciando com `import "server-only";`, importando `createClient` de `"openapi-fetch"`, `cookies` de `"next/headers"`, `env` de `@/lib/env` e `paths` de `@/lib/api/contracts`, e implementando `createNestClient(init?: { accessToken?: string; headers?: HeadersInit })` byte-verbatim conforme `### Frontend Runtime → TD-04 → Setup` (per `next-frontend-openapi-typing/TD-01`, `TD-04`, `next-frontend-config-base/TD-02`, `TD-05`).
2. Exportar em `next-frontend/lib/api/nest-client.ts` um cliente público/stateless `getPublicNestClient()` (ou instância `nestClient` sem leitura implícita de `cookies()`, permitindo uso seguro dentro de funções RSC `"use cache"`) e o helper assíncrono `getAuthenticatedNestClient(cookieName = "access_token")` que lê `(await cookies()).get(cookieName)?.value` em contextos dinâmicos (`app/api/**/route.ts`, RSCs dinâmicos e `"use cache: private"`) e injeta `Authorization: Bearer ${token}` quando o cookie existe (per `next-frontend-openapi-typing/TD-04`).
3. Criar `next-frontend/lib/api/bff-client.ts` (sem `"server-only"`, seguro para importação em módulos `"use client"`) exportando `createBffClient(options?: ClientOptions)` e `export const bffClient = createClient<BffPaths>({ baseUrl: "/api" })` tipado contra `BffPaths` de `@/lib/api/bff-schema` byte-verbatim conforme `### Frontend Runtime → TD-04 → Setup` (per `next-frontend-openapi-typing/TD-01`, `TD-03`, `TD-04`).

**Tests:** _(empty — Setup SI; smoke-gated by AC; behavior tests live in Migration + Verification SIs)_

**Dependencies:** SI-02

**Acceptance criteria:**

- `next-frontend/lib/api/nest-client.ts` contém `import "server-only"` no topo, resolve `baseUrl` exclusivamente via `env.API_URL` de `@/lib/env` (sem ler `process.env` diretamente) e retorna tuplas `{ data, error, response }` tipadas contra `paths` e `ErrorResponseDto`.
- `getPublicNestClient()` / `createNestClient()` sem `accessToken` não invoca `cookies()`, permanecendo compatível com escopos `"use cache"` do Next.js 16.5 (`cacheComponents: true`).
- `getAuthenticatedNestClient()` lê `await cookies()` e anexa `Authorization: Bearer <token>` apenas quando o cookie de acesso está presente.
- `next-frontend/lib/api/bff-client.ts` aponta exclusivamente para `baseUrl: "/api"`, não referencia `env.API_URL` nem módulos `server-only`, e pode ser importado por Client Components (`"use client"`) sem erro de compilação ou bundle.
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck` e `npm run lint` concluem com código `0`.

---

### SI-04 — Factories MSW tipadas por schema (`openapi-msw` e `msw` em `next-frontend/mocks/`) (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-openapi-typing/TD-05` → Setup

**Description:** Instala `openapi-msw` e `msw` como dependências de desenvolvimento e materializa as factories tipadas `nestHttp` e `bffHttp`, os handlers baseline e o servidor `msw/node` prontos para integração offline com o Vitest na Frente 3.

**Technical actions:**

1. Instalar `"openapi-msw": "^2.1.0"` e `"msw": "^2.10.5"` em `devDependencies` de `next-frontend/package.json` executando `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm install -D openapi-msw@^2.1.0 msw@^2.10.5` (garantindo alinhamento da peer dependency de `msw` exigida por `openapi-msw`, sem instalar `vitest` ou `@playwright/test` fora de escopo) (per `next-frontend-openapi-typing/TD-05`).
2. Criar `next-frontend/mocks/http.ts` importando `createOpenApiHttp` de `"openapi-msw"`, `env` de `@/lib/env`, `paths` de `@/lib/api/contracts` e `BffPaths` de `@/lib/api/bff-schema`, e exportando `export const nestHttp = createOpenApiHttp<paths>({ baseUrl: env.API_URL })` e `export const bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" })` byte-verbatim conforme `### Frontend Runtime → TD-05 → Setup` (mantendo `.untyped` acessível para testes de fault injection) (per `next-frontend-openapi-typing/TD-05`).
3. Criar `next-frontend/mocks/handlers.ts` exportando `nestHandlers` (contendo ao menos o handler baseline tipado `nestHttp.get("/", ({ response }) => ...)` validado contra `lib/api/schema.d.ts`), `bffHandlers: HttpHandler[] = []` (a ser preenchido conforme rotas sejam registradas em `BffPaths`) e `export const handlers: HttpHandler[] = [...nestHandlers, ...bffHandlers]` (per `next-frontend-openapi-typing/TD-05`).
4. Criar `next-frontend/mocks/server.ts` importando `setupServer` de `"msw/node"` e `handlers` de `"./handlers"`, exportando `export const server = setupServer(...handlers)` byte-verbatim conforme `### Frontend Runtime → TD-05 → Setup` (sem acoplar hooks de lifecycle do Vitest neste arquivo, que pertencerão ao `vitest.setup.ts` na task de bootstrap da Frente 3) (per `next-frontend-openapi-typing/TD-05`).

**Tests:** _(empty — Setup SI; smoke-gated by AC; behavior tests live in Migration + Verification SIs)_

**Dependencies:** SI-02

**Acceptance criteria:**

- `next-frontend/package.json` declara `"openapi-msw"` e `"msw"` em `devDependencies` sem conflitos de peer dependency em `package-lock.json`, e não introduz pacotes de test runner fora de escopo (`vitest`, `@playwright/test`).
- `next-frontend/mocks/http.ts` exporta `nestHttp` (`OpenApiHttpHandlers<paths>`) e `bffHttp` (`OpenApiHttpHandlers<BffPaths>`), incluindo `nestHttp.untyped` e `bffHttp.untyped`.
- `next-frontend/mocks/handlers.ts` e `next-frontend/mocks/server.ts` compilam sem erros em `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck`, validando rotas, métodos HTTP e status codes contra `lib/api/schema.d.ts` e `BffPaths`.
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run lint` conclui com código `0` sobre `next-frontend/mocks/*.ts`.

---

### SI-05 — Alinhamento de `next-frontend/AGENTS.md` e verificação integrada container-native (Migration & Verification)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-openapi-typing/TD-04` → Migração row for `next-frontend/AGENTS.md` & `TD-01`..`TD-05` → Verificação

**Description:** Atualiza a documentação operacional em `next-frontend/AGENTS.md` para refletir o workflow OpenAPI 100% container-native e executa a bateria completa de verificação de paridade, drift, tipagem, lint, build Turbopack e isolamento `server-only`.

**Technical actions:**

1. Ler `next-frontend/AGENTS.md` preservando integralmente os blocos auto-gerenciados `<!-- BEGIN:nextjs-agent-rules -->`, `<!-- BEGIN:nextjs-agent-upgrade -->` e `<!-- BEGIN:nextjs-agent-feedback -->`.
2. Atualizar `## Commands & Quality Gates`, `## Test Architecture, Conventions & Placement`, `## Architecture, Project Structure & Layer Separation` e `## API & OpenAPI Contract Conventions` em `next-frontend/AGENTS.md` para: (a) mover `npm run api:types` (e `npm run api:check`) para a lista de comandos executados dentro do container `next-frontend`, deixando `npm run test:e2e` como única exceção host-only de script npm; (b) documentar o fluxo de sincronização `cp nestjs-project/openapi.json next-frontend/openapi.json` seguido de `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run api:types`; e (c) documentar os papéis de `lib/api/contracts.ts` (barrel único `export type`), `lib/api/bff-schema.ts` (`BffPaths`), `lib/api/nest-client.ts` (`server-only` para BFF & RSCs), `lib/api/bff-client.ts` (`/api` para Client Components) e `mocks/http.ts` (`openapi-msw`) (per `next-frontend-openapi-typing/TD-01`, `TD-02`, `TD-03`, `TD-04`, `TD-05`).
3. Executar sequencialmente os checks de regressão e compilação: paridade `cmp -s nestjs-project/openapi.json next-frontend/openapi.json`, regeneração e drift `npm run api:check` + `git diff --exit-code next-frontend/lib/api/schema.d.ts`, `npx --no-install next typegen`, `npm run typecheck`, `npm run lint`, `npm run build` dentro do container `next-frontend`, além de um teste negativo temporário confirmando que importar `@/lib/api/nest-client` a partir de um arquivo `"use client"` falha no build Turbopack (removendo o arquivo temporário imediatamente após a confirmação) (per `next-frontend-openapi-typing/TD-01`, `TD-02`, `TD-03`, `TD-04`, `TD-05`).

**Tests:** _(empty — Vitest runner bootstrap pending per next-frontend/AGENTS.md; compile-time, drift, and Turbopack server-only guards verified via AC)_

**Dependencies:** SI-01, SI-02, SI-03, SI-04

**Acceptance criteria:**

- `next-frontend/AGENTS.md` não classifica mais `npm run api:types` como exceção host-only dependente de `../nestjs-project/openapi.json`, documenta `next-frontend/openapi.json` + container `npm run api:types` e preserva intactos os três blocos `<!-- BEGIN:nextjs-agent-* -->`.
- `cmp -s nestjs-project/openapi.json next-frontend/openapi.json` e `git diff --exit-code next-frontend/lib/api/schema.d.ts` (após `npm run api:check` no container) retornam código `0`.
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npx --no-install next typegen` e `npm run typecheck` concluem com código `0`.
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run lint` conclui com `0` erros e `0` warnings.
- `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run build` conclui com código `0` sob `cacheComponents: true`.
- Uma importação de `@/lib/api/nest-client` em componente `"use client"` é rejeitada em tempo de build pelo Turbopack devido à guarda `import "server-only"`, e nenhuma sonda temporária permanece na worktree ao final.

---

## Technical Specifications

### Frontend Runtime

#### next-frontend-openapi-typing/TD-01 — OpenAPI Codegen & Typed HTTP Client Tooling

**Pattern:** Builds directly on the already-installed `openapi-typescript@7.13.0` (`openapi-docs-nestjs/TD-05`) with zero generated runtime JS churn while gaining compile-time path/query/body checking and `{ data, error, response }` `ErrorResponseDto` narrowing over native `fetch`, avoiding custom generic plumbing and multi-file runtime SDK generators. `openapi-typescript` generates zero-runtime `paths`, `operations`, and `components` declarations into `next-frontend/lib/api/schema.d.ts` from the local `next-frontend/openapi.json` copy inside the `next-frontend` container, and `openapi-fetch` (`createClient<paths>()` / `createClient<BffPaths>()`) executes typed HTTP calls over native `globalThis.fetch` with full Next.js 16.5 `RequestInit` passthrough.

**Setup:**

```ts
// next-frontend/package.json (scripts)
// "api:types": "openapi-typescript ./openapi.json -o ./lib/api/schema.d.ts"

// next-frontend/lib/api/nest-client.ts & next-frontend/lib/api/bff-client.ts
const nestClient = createClient<paths>({ baseUrl: env.API_URL });
const bffClient = createClient<BffPaths>({ baseUrl: "/api" });
// Discriminated { data, error, response } tuple — 2xx vs 204 vs ErrorResponseDto
```

**Aplicação:** aplica-se a todas as chamadas HTTP REST em `next-frontend/` — tanto no cliente upstream server-side (`next-frontend/lib/api/nest-client.ts` consumido por `next-frontend/app/api/**/route.ts` e RSCs) quanto no cliente browser-side (`next-frontend/lib/api/bff-client.ts` consumido por Client Components em `next-frontend/components/**`) — proibindo `fetch` manual não tipado para rotas cobertas por `paths` ou `BffPaths`.

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/package.json` | `"api:types"` aponta para `../nestjs-project/openapi.json` fora do bind mount do container e não declara `openapi-fetch` | Apontar `"api:types"` para `./openapi.json`, adicionar script de verificação de drift `"api:check"` e declarar `"openapi-fetch": "^0.17.0"` em `dependencies` | SI-01, SI-02 |

**Verificação:**

- **Unit:** verificação estática em tempo de compilação (`npm run typecheck`) sobre `next-frontend/lib/api/schema.d.ts` e sobre o narrowing da tupla `{ data, error, response }` (`ErrorResponseDto`: `{ statusCode, error, message }`); suítes unitárias/integradoras de runtime em `next-frontend/lib/api/__tests__/*.spec.ts` serão habilitadas assim que o runner Vitest for inicializado na task dedicada de bootstrap de testes ("Frente 3").
- **Integration:** nas futuras suítes `*.integration-spec.ts(x)` (após o bootstrap da Frente 3), chamadas via `nestClient` e `bffClient` serão interceptadas nativamente por `msw/node` sobre `globalThis.fetch` sem adaptadores customizados.
- **E2E:** _Não aplicável nesta task (sem novas telas ou fluxos de UI)._
- **Regression guards:** `docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run api:types` seguido de `git diff --exit-code next-frontend/lib/api/schema.d.ts` e `cmp -s nestjs-project/openapi.json next-frontend/openapi.json` garantem zero drift entre o produtor NestJS, a cópia local e os tipos commitados.

#### next-frontend-openapi-typing/TD-03 — BFF Route Handler ↔ Component Contract Sharing & Re-Export Strategy

**Pattern:** Keeps `lib/api/schema.d.ts` as the single DTO and `ErrorResponseDto` source across both layers while accurately typing `httpOnly` cookie transformations and restricting Layer (b) calls to actually implemented `/api/**` Route Handlers. Um único barrel `next-frontend/lib/api/contracts.ts` reexporta aliases explícitos `export type` (zero custo runtime) extraídos de `components["schemas"]`, `paths` e `operations` (incluindo `ApiError = components["schemas"]["ErrorResponseDto"]` e os DTOs de domínio atuais), enquanto `next-frontend/lib/api/bff-schema.ts` define o mapa derivado `BffPaths` (e helpers de operação 1:1 passthrough vs payload adaptado pelo BFF, como stripping de `access_token` / `refresh_token` para cookies `httpOnly`) consumido tanto por `NextResponse.json<...>()` nas rotas `app/api/**/route.ts` quanto por `createClient<BffPaths>({ baseUrl: "/api" })` e `createOpenApiHttp<BffPaths>({ baseUrl: "/api" })`.

**Setup:**

```ts
// next-frontend/lib/api/contracts.ts
export type ApiError = components["schemas"]["ErrorResponseDto"];
export type RegisterDto = components["schemas"]["RegisterDto"];
export type LoginDto = components["schemas"]["LoginDto"];
export type AuthUserResponseDto = components["schemas"]["AuthUserResponseDto"];

// next-frontend/lib/api/bff-schema.ts
export type BffPassthroughPath<P extends keyof paths> = paths[P];
export type BffPaths = Record<string, never>; // populated per implemented app/api/**/route.ts
```

**Aplicação:** aplica-se a todos os BFF Route Handlers futuros (`next-frontend/app/api/**/route.ts`), Server Components (`next-frontend/app/**`), Client Components (`next-frontend/components/**`) e mocks MSW (`next-frontend/mocks/**`), que devem importar tipos de domínio e `ApiError` exclusivamente de `@/lib/api/contracts` e registrar cada rota `/api/*` implementada em `@/lib/api/bff-schema` (`BffPaths`).

**Migração:**

_No existing files require refactor — Setup SI is the only application of this pattern in the current phase._

**Verificação:**

- **Unit:** `npm run typecheck` valida que todos os aliases de `@/lib/api/contracts` resolvem diretamente contra `components["schemas"]` / `paths` de `lib/api/schema.d.ts` (sem interfaces DTO duplicadas) e que `BffPaths` rejeita em tempo de compilação chamadas a rotas `/api/*` ainda não registradas.
- **Integration:** quando rotas `next-frontend/app/api/**/route.ts` forem implementadas nas fases de feature (iniciando em `auth-frontend`), `*.integration-spec.ts` verificará paridade de payload e preservação de `ErrorResponseDto` (`{ statusCode, error, message }`) entre Route Handler e `BffPaths`.
- **E2E:** _Não aplicável nesta task._
- **Regression guards:** `npm run build` e `npm run lint` confirmam que `lib/api/contracts.ts` e `lib/api/bff-schema.ts` emitem zero código JavaScript no bundle cliente (`export type` puro).

#### next-frontend-openapi-typing/TD-04 — RSC vs Client Component Transport Boundary & Client Isolation

**Pattern:** Aligns with Next.js 16.5's `cacheComponents: true` data-access model and existing `lib/env.ts` (`API_URL` only), avoiding container loopback port pitfalls, double serialization, and manual cookie proxying while enforcing compile-time `server-only` isolation. `next-frontend/lib/api/nest-client.ts` é protegido com `import "server-only"` e expõe o cliente tipado upstream contra `env.API_URL` (suportando chamadas públicas compatíveis com `"use cache"` sem leitura implícita de cookies, além de helper autenticado que encaminha `Authorization: Bearer ${accessToken}` lido de `await cookies()` em contextos dinâmicos / `"use cache: private"` / BFF Route Handlers). Client Components (`"use client"`) importam exclusivamente `next-frontend/lib/api/bff-client.ts` (`baseUrl: "/api"`), compartilhando os tipos de `@/lib/api/contracts`.

**Setup:**

```ts
// next-frontend/lib/api/nest-client.ts
import "server-only";
export function createNestClient(init?: { accessToken?: string; headers?: HeadersInit }) {
  return createClient<paths>({
    baseUrl: env.API_URL,
    headers: init?.accessToken
      ? { Authorization: `Bearer ${init.accessToken}`, ...init?.headers }
      : init?.headers,
  });
}

// next-frontend/lib/api/bff-client.ts
export const bffClient = createClient<BffPaths>({ baseUrl: "/api" });
```

**Aplicação:**
- `next-frontend/lib/api/nest-client.ts` (`server-only`): adotado exclusivamente por BFF Route Handlers (`next-frontend/app/api/**/route.ts`), Server Components (`next-frontend/app/**/page.tsx`, `layout.tsx`), Server Actions e funções server-side (`next-frontend/lib/api/server/**`, incluindo helpers `"use cache"` e `"use cache: private"`).
- `next-frontend/lib/api/bff-client.ts`: adotado exclusivamente por Client Components (`"use client"` em `next-frontend/components/**`) e hooks client-side (`next-frontend/hooks/**`) para chamadas same-origin `/api/*`.

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/AGENTS.md` | Documenta `npm run api:types` como exceção host-only (`../nestjs-project/openapi.json`) e ainda não descreve os módulos `contracts.ts`, `bff-schema.ts`, `nest-client.ts`, `bff-client.ts` e `mocks/http.ts` | Mover `npm run api:types` para comandos executados dentro do container `next-frontend` e documentar o fluxo da cópia local `openapi.json`, fronteira `nestClient` (`server-only`) vs `bffClient` (`/api`) e factories `openapi-msw` | SI-05 |

**Verificação:**

- **Unit:** `npm run typecheck` valida a assinatura de `createNestClient`, `getAuthenticatedNestClient` (leitura assíncrona de `cookies()`) e `bffClient`; após o bootstrap do Vitest (Frente 3), `lib/api/__tests__/nest-client.spec.ts` verificará injeção do header `Authorization: Bearer <token>` e ausência de leitura de `cookies()` no cliente público.
- **Integration:** o bundler Turbopack (`npm run build`) rejeita em tempo de compilação qualquer importação direta ou transitiva de `@/lib/api/nest-client` a partir de módulos `"use client"`.
- **E2E:** _Não aplicável nesta task._
- **Regression guards:** `npm run build` dentro do container `next-frontend` conclui com `cacheComponents: true` ativo sem exigir `INTERNAL_APP_URL` nem `NEXT_PUBLIC_API_URL` em `lib/env.ts`.

#### next-frontend-openapi-typing/TD-05 — Schema-Driven MSW Mocking Strategy ("Frente 3" Integration)

**Pattern:** Enforces compile-time URL, method, parameter, status-code, and `ErrorResponseDto` contract safety across both BFF (`API_URL`) and Client Component (`/api`) Vitest suites directly from `lib/api/schema.d.ts` with deterministic fixtures, zero extra codegen artifacts, and full container offline isolation. Instala `openapi-msw` e `msw` como `devDependencies` e expõe em `next-frontend/mocks/http.ts` duas factories tipadas sobre `msw/node` — `nestHttp = createOpenApiHttp<paths>({ baseUrl: env.API_URL })` (para specs de BFF Route Handlers contra o upstream NestJS) e `bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" })` (para specs de Client Components contra o BFF), preservando `.untyped` para injeção de falhas — além de `next-frontend/mocks/handlers.ts` e `next-frontend/mocks/server.ts` (`setupServer(...handlers)`), prontos para conexão imediata no `setupFiles` do Vitest quando a Frente 3 for inicializada.

**Setup:**

```ts
// next-frontend/mocks/http.ts
export const nestHttp = createOpenApiHttp<paths>({ baseUrl: env.API_URL });
export const bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" });

// next-frontend/mocks/server.ts
export const server = setupServer(...handlers);
```

**Aplicação:** aplica-se a todos os handlers MSW compartilhados (`next-frontend/mocks/handlers.ts`) e overrides por teste (`server.use(...)`) nas futuras suítes `next-frontend/app/api/**/__tests__/*.integration-spec.ts` (usando `nestHttp`) e `next-frontend/components/**/__tests__/*.integration-spec.tsx` / `next-frontend/app/**/__tests__/*.integration-spec.tsx` (usando `bffHttp`), proibindo mocks de rede desconectados do schema OpenAPI.

**Migração:**

_No existing files require refactor — Setup SI is the only application of this pattern in the current phase._

**Verificação:**

- **Unit:** `npm run typecheck` valida em tempo de compilação os handlers baseline em `next-frontend/mocks/handlers.ts` (existência da rota em `paths` / `BffPaths`, método HTTP, status code `200`/`201`/`204` vs payload JSON/empty e shape `ErrorResponseDto`).
- **Integration:** quando o runner Vitest for conectado na task de bootstrap da Frente 3, `vitest.setup.ts` registrará `server.listen({ onUnhandledRequest: "error" })`, `server.resetHandlers()` e `server.close()` consumindo `next-frontend/mocks/server.ts` sem retrabalho.
- **E2E:** _Não aplicável (Playwright E2E executa contra o servidor real em `http://localhost:3001`, sem MSW)._
- **Regression guards:** `npm run typecheck` falha automaticamente sempre que uma mudança em `next-frontend/openapi.json` + `npm run api:types` invalidar rotas, parâmetros, status codes ou campos de DTO utilizados em `next-frontend/mocks/handlers.ts`.

---

## Dependency Map

SI-01 (root — Setup: local `next-frontend/openapi.json` copy + container `api:types` / `api:check`)
└── SI-02 — depends on SI-01 (runtime packages + `lib/api/contracts.ts` barrel and `lib/api/bff-schema.ts` over synced `schema.d.ts`)
    ├── SI-03 — depends on SI-02 (`lib/api/nest-client.ts` with `server-only` and `lib/api/bff-client.ts` over `/api`)
    └── SI-04 — depends on SI-02 (`openapi-msw` + `msw` typed factories and server in `next-frontend/mocks/`)
        └── SI-05 — depends on SI-01, SI-02, SI-03, SI-04 (`next-frontend/AGENTS.md` update + full drift, typecheck, lint, build, and `server-only` verification)

---

## Deliverables

- [ ] SI-01 — Cópia local `next-frontend/openapi.json`, script container-native `api:types` e gate de paridade/drift (Setup)
- [ ] SI-02 — Dependências runtime e camada de contratos compartilhados (`next-frontend/lib/api/contracts.ts` e `next-frontend/lib/api/bff-schema.ts`) (Setup)
- [ ] SI-03 — Clientes HTTP tipados com isolamento server/client (`next-frontend/lib/api/nest-client.ts` e `next-frontend/lib/api/bff-client.ts`) (Setup)
- [ ] SI-04 — Factories MSW tipadas por schema (`openapi-msw` e `msw` em `next-frontend/mocks/`) (Setup)
- [ ] SI-05 — Alinhamento de `next-frontend/AGENTS.md` e verificação integrada container-native (Migration & Verification)

**Full test suites:**

- [ ] OpenAPI spec parity & generated schema drift checks pass (`cmp -s nestjs-project/openapi.json next-frontend/openapi.json && docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run api:check && git diff --exit-code next-frontend/lib/api/schema.d.ts`)
- [ ] Type/compilation checks pass (`docker compose -f next-frontend/compose.yaml exec -T next-frontend npx --no-install next typegen && docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run typecheck`)
- [ ] Lint passes cleanly (`docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run lint`)
- [ ] Project builds successfully (`docker compose -f next-frontend/compose.yaml exec -T next-frontend npm run build`)
- [ ] Frontend Vitest unit/integration suites (`next-frontend/lib/api/__tests__/*.spec.ts`, `next-frontend/mocks/`) — _bootstrap pending per `next-frontend/AGENTS.md` (deferred to the dedicated Vitest/MSW bootstrap task; compile-time and Turbopack `server-only` contracts verified via SI-05 container checks)_
