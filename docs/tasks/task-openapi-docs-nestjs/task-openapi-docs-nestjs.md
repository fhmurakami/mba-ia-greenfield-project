---
kind: task
name: task-openapi-docs-nestjs
test_specs_aware: true
sources_mtime:
  docs/tasks/task-openapi-docs-nestjs/context.md: "2026-12-20 19:24:58.114004108 -0300"
  docs/tasks/task-openapi-docs-nestjs/library-refs.md: "2026-12-16 19:16:20.467964499 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-20 19:11:15.138684629 -0300"
---

# OpenAPI Documentation & Contract Strategy (Nest.js)

## Objective

OpenAPI specification and documentation architecture for the Nest.js backend: spec generation paradigm, DTO/controller metadata extraction, interactive UI viewer, environment exposure policy, and cross-layer OpenAPI contract sync with Next.js.

---

## Step Implementations

### SI-1 — Infra: Instalar `@nestjs/swagger` e configurar CLI plugin + transformer `ts-jest`

**Description:** Instala `@nestjs/swagger` no backend e habilita o CLI plugin com `classValidatorShim: true` tanto no build do NestJS quanto no `ts-jest` para derivação automática de schemas OpenAPI a partir de DTOs e `class-validator`.

**Technical actions:**

1. Instalar `@nestjs/swagger` (`^11.0.0`) em `nestjs-project/` via `docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm install @nestjs/swagger` (per `openapi-docs-nestjs/TD-01`).
2. Configurar o plugin `@nestjs/swagger` em `nestjs-project/nest-cli.json` (`compilerOptions.plugins`) com `{ "name": "@nestjs/swagger", "options": { "classValidatorShim": true, "introspectComments": false } }` (per `openapi-docs-nestjs/TD-02`).
3. Criar `nestjs-project/test/swagger-plugin.transformer.js` exportando `name: 'nestjs-swagger-transformer'`, `version: 1` e `factory: (cs) => transformer.before({ classValidatorShim: true }, cs.program)` (per `openapi-docs-nestjs/TD-02`).
4. Registrar `astTransformers.before: ["<rootDir>/swagger-plugin.transformer.js"]` na configuração do `ts-jest` em `nestjs-project/test/jest-e2e.json` (per `openapi-docs-nestjs/TD-02`).

**Tests:** _(empty — Infra)_

**Dependencies:** none

**Acceptance criteria:**

- `nestjs-project` compila sem erros via `npm run build` com o plugin `@nestjs/swagger` habilitado em `nest-cli.json`.
- As suítes existentes (`npm test` e `npm run test:e2e`) passam integralmente com o AST transformer configurado no `ts-jest`.
- `@nestjs/swagger` (`^11.0.0`) está declarado em `nestjs-project/package.json` sem conflitos de peer dependency com `@nestjs/core` `11.x`.

---

### SI-2 — Configurar política de exposição de OpenAPI via `@nestjs/config` + Joi

**Description:** Adiciona namespace tipado `swaggerConfig` e validação Joi em `env.validation.ts` para controlar a exposição da documentação OpenAPI por ambiente (`development` e `test` habilitados por padrão; `production` desabilitado por padrão com opt-in explícito).

**Technical actions:**

1. Criar `nestjs-project/src/config/swagger.config.ts` usando `registerAs('swagger', ...)` expondo `enabled` (respeitando override explícito `SWAGGER_ENABLED`, com fallback `NODE_ENV !== 'production'`) e `path` (`'docs'`) (per `openapi-docs-nestjs/TD-04`).
2. Adicionar validação Joi para `SWAGGER_ENABLED` (`Joi.boolean().optional()`) em `nestjs-project/src/config/env.validation.ts` preservando `allowUnknown: true, abortEarly: false` (per `openapi-docs-nestjs/TD-04`).
3. Registrar `swaggerConfig` no `ConfigModule.forRoot({ load: [...] })` em `nestjs-project/src/app.module.ts` e documentar `SWAGGER_ENABLED` com comentário explicativo em `nestjs-project/.env.example` (per `openapi-docs-nestjs/TD-04`).
4. Implementar testes unitários para o schema Joi (`SWAGGER_ENABLED`) e para a resolução de `swaggerConfig` em todos os valores de `NODE_ENV` e overrides (per `openapi-docs-nestjs/TD-04`).

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `env.validation.ts` | Unit: validação Joi de `SWAGGER_ENABLED` (ausente, booleano válido, valor inválido) | `src/config/env.validation.spec.ts` |
| `swagger.config.ts` | Unit: defaults por `NODE_ENV` (`development`, `test`, `production`) e override explícito | `src/config/swagger.config.spec.ts` |

**Dependencies:** none

**Acceptance criteria:**

- Com `NODE_ENV=development` e `SWAGGER_ENABLED` ausente, `swaggerConfig().enabled` retorna `true`.
- Com `NODE_ENV=test` e `SWAGGER_ENABLED` ausente, `swaggerConfig().enabled` retorna `true`.
- Com `NODE_ENV=production` e `SWAGGER_ENABLED` ausente, `swaggerConfig().enabled` retorna `false`; com `SWAGGER_ENABLED=true`, retorna `true`.
- Com `SWAGGER_ENABLED` contendo valor não booleano, a validação de ambiente falha no startup com erro Joi descritivo.

---

### SI-3 — Extrair DTOs de resposta e anotar controllers com metadados OpenAPI

**Description:** Extrai tipos de retorno inline dos controllers existentes para classes DTO de resposta (incluindo o contrato de erro padronizado) e adiciona metadados mínimos de operação OpenAPI para que o CLI plugin derive schemas completos.

**Technical actions:**

1. Criar `nestjs-project/src/common/dto/error-response.dto.ts` modelando `{ statusCode, error, message }` conforme formato de erro herdado (per `auth-backend/TD-07`, `openapi-docs-nestjs/TD-01`).
2. Extrair os tipos de retorno inline dos endpoints de `AuthController` para classes DTO dedicadas em `nestjs-project/src/auth/dto/` (per `openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-02`).
3. Atualizar as assinaturas dos handlers em `AuthController` (e `AppController`, se aplicável) com tipos de retorno explícitos baseados nas novas classes DTO (per `openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-02`).
4. Adicionar decoradores mínimos de operação (`@ApiTags`, `@ApiOperation`, `@ApiResponse` para códigos de status/erros de domínio e `@ApiBearerAuth` / override de segurança nas rotas `@Public()`) apenas onde o CLI plugin não infere automaticamente (per `openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-02`).

**Tests:** _(empty — DTOs e controllers são verificados via E2E em SI-4 e pela suíte E2E existente)_

**Dependencies:** SI-1 _(plugin `@nestjs/swagger` necessário para compilação e extração de metadados)_

**Acceptance criteria:**

- Todos os handlers de `AuthController` declaram tipos de retorno explícitos baseados em classes DTO (nenhum objeto literal inline como tipo de retorno).
- `ErrorResponseDto` expõe exatamente as propriedades `statusCode`, `error` e `message` (`auth-backend/TD-07`).
- Todos os endpoints existentes em `/auth/*` preservam exatamente os mesmos status codes e payloads na suíte `test/auth.e2e-spec.ts`.
- `npx tsc --noEmit` e `npm run lint` passam sem erros em `nestjs-project/`.

---

### SI-4 — Configurar `SwaggerModule` no bootstrap compartilhado e expor `/docs`, `/docs-json` e `/docs-yaml`

**Description:** Monta o documento OpenAPI 3.0 com autenticação Bearer JWT global e registra a interface interativa do Swagger UI + endpoints JSON/YAML em `configureApp(app)` condicionados a `swaggerConfig.enabled`.

**Technical actions:**

1. Criar `nestjs-project/src/common/setup-swagger.ts` exportando `buildOpenApiDocument(app)` com `DocumentBuilder` (`.setTitle('StreamTube API')`, `.setVersion('1.0')`, `.addBearerAuth()`, `.addSecurityRequirements('bearer')`) e `SwaggerModule.createDocument(app, config)` (per `openapi-docs-nestjs/TD-01`).
2. Exportar `setupSwagger(app)` em `nestjs-project/src/common/setup-swagger.ts` lendo `swaggerConfig` via `app.get<ConfigType<typeof swaggerConfig>>(swaggerConfig.KEY)`: quando `enabled === true`, registrar `SwaggerModule.setup(config.path, app, () => buildOpenApiDocument(app), { swaggerOptions: { persistAuthorization: true }, customSiteTitle: 'StreamTube API Docs' })`; quando `enabled === false`, não montar o Swagger (per `openapi-docs-nestjs/TD-03`, `openapi-docs-nestjs/TD-04`, `### API Contracts`).
3. Invocar `setupSwagger(app)` dentro de `configureApp(app)` em `nestjs-project/src/common/configure-app.ts` para manter paridade entre `src/main.ts` e os testes E2E (per `openapi-docs-nestjs/TD-04`).
4. Criar suíte E2E `nestjs-project/test/swagger.e2e-spec.ts` verificando `GET /docs`, `GET /docs-json` e `GET /docs-yaml` quando habilitado (incluindo `components.securitySchemes.bearer`, rotas de `/auth/*` e constraints derivadas do `class-validator`) e retorno `404` quando desabilitado (`SWAGGER_ENABLED=false`) (per `openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-03`, `openapi-docs-nestjs/TD-04`).

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `setup-swagger.ts` + `configure-app.ts` | E2E: endpoints `/docs`, `/docs-json`, `/docs-yaml`, documento OpenAPI 3.0 e gating por ambiente | `test/swagger.e2e-spec.ts` |

**Dependencies:** SI-1, SI-2, SI-3 _(plugin configurado, `swaggerConfig` disponível e DTOs/controllers anotados)_

**Acceptance criteria:**

- Com `NODE_ENV=test` (exposição habilitada por padrão), `GET /docs` retorna `200` com `text/html` contendo Swagger UI com assets estáticos locais (sem CDN externo).
- Com `NODE_ENV=test`, `GET /docs-json` retorna `200` com `application/json` contendo `openapi` (`3.0.x`), `components.securitySchemes.bearer`, rotas `/auth/*` e schemas de DTO refletindo constraints de `class-validator`.
- Com `NODE_ENV=test`, `GET /docs-yaml` retorna `200` com `text/yaml` contendo a especificação OpenAPI 3.0.
- Com `SWAGGER_ENABLED=false` (ou `NODE_ENV=production` sem opt-in), `GET /docs`, `GET /docs-json` e `GET /docs-yaml` retornam `404`.
- As rotas de `/auth/*` continuam aplicando autenticação Bearer JWT e validação global sem regressão.

---

### SI-5 — Exportar `openapi.json` e configurar geração de tipos com `openapi-typescript` no `next-frontend`

**Description:** Cria o gerador CLI offline de `nestjs-project/openapi.json` e configura `openapi-typescript` como `devDependency` em `next-frontend/` para sincronizar os tipos de contrato em `next-frontend/lib/api/schema.d.ts` com zero custo de runtime.

**Technical actions:**

1. Criar script CLI `nestjs-project/src/scripts/generate-openapi.ts` que inicializa a aplicação NestJS sem abrir porta HTTP (`NestFactory.create(AppModule, { logger: false })`), reutiliza `buildOpenApiDocument(app)` de `src/common/setup-swagger.ts`, grava `nestjs-project/openapi.json` em JSON formatado de forma determinística e encerra com `await app.close()` (per `openapi-docs-nestjs/TD-05`).
2. Adicionar script `"openapi:generate"` em `nestjs-project/package.json` executando o gerador e gerar o arquivo inicial `nestjs-project/openapi.json` dentro do container `nestjs-api` (per `openapi-docs-nestjs/TD-05`).
3. Instalar `openapi-typescript` (`^7.0.0`) como `devDependency` em `next-frontend/package.json` e adicionar script `"api:types": "openapi-typescript ../nestjs-project/openapi.json -o ./lib/api/schema.d.ts"` (per `openapi-docs-nestjs/TD-05`).
4. Executar `npm run api:types` em `next-frontend/` para gerar `next-frontend/lib/api/schema.d.ts` exportando `paths` e `components` a partir do arquivo local `../nestjs-project/openapi.json` (per `openapi-docs-nestjs/TD-05`).
5. Validar compilação e lint em ambos os subprojetos (`npx tsc --noEmit` + `npm run lint` em `nestjs-project/` via container; `npm run typecheck` + `npm run lint` + `npm run build` em `next-frontend/`) (per `openapi-docs-nestjs/TD-05`).

**Tests:** _(empty — build-time CLI generation; verificado pela execução determinística de `openapi:generate`, `api:types` e typecheck/build do `next-frontend`)_

**Dependencies:** SI-4 _(`buildOpenApiDocument` disponível e documento OpenAPI validado em E2E)_

**Acceptance criteria:**

- Executar `npm run openapi:generate` dentro do container `nestjs-api` gera `nestjs-project/openapi.json` válido em OpenAPI 3.0 sem depender de servidor HTTP ativo.
- Executar `npm run api:types` em `next-frontend/` gera `next-frontend/lib/api/schema.d.ts` offline contendo `paths` e `components` correspondentes aos endpoints e DTOs do backend.
- `next-frontend/` passa `npm run typecheck`, `npm run lint` e `npm run build` sem erros e sem incluir `openapi-typescript` em `dependencies` de runtime.
- Re-executar `openapi:generate` seguido de `api:types` sem alterações nos controllers/DTOs produz saída idêntica nos dois artefatos.

---

### SI-6 (amendment of SI-3) — Enriquecer DTOs, controllers e `DocumentBuilder` com metadados OpenAPI explícitos

**Description:** Complementa a derivação automática do `@nestjs/swagger` CLI plugin com metadados explícitos (`@ApiProperty`/`@ApiPropertyOptional`, `@ApiOperation`, `@ApiQuery`, `@ApiBody`, `@Api*Response` com descrições, formatos, exemplos concretos de payload e exemplos de códigos de erro de domínio por status code) em todos os DTOs, controllers e no `DocumentBuilder`, atendendo à revisão de `openapi-docs-nestjs/TD-02` (2026-12-20).

**Technical actions:**

1. Enriquecer `buildOpenApiDocument(app)` em `nestjs-project/src/common/setup-swagger.ts` com `.setDescription(...)`, tags descritivas (`.addTag(...)`) e metadados de servidor/versão no `DocumentBuilder`, preservando `addBearerAuth()` e `addSecurityRequirements('bearer')` (per `openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-02` Revision 2026-12-20).
2. Adicionar `@ApiProperty` (e `@ApiPropertyOptional`, quando aplicável) com `description`, `example` e `format` (ex.: `email`, `uuid`, `date-time`, `password`) em `nestjs-project/src/common/dto/error-response.dto.ts` e em todos os DTOs de request, query e response em `nestjs-project/src/auth/dto/*.dto.ts`, mantendo compatibilidade integral com `classValidatorShim: true` (per `openapi-docs-nestjs/TD-02` Revision 2026-12-20, `auth-backend/TD-06`, `auth-backend/TD-07`).
3. Enriquecer todos os handlers de `nestjs-project/src/auth/auth.controller.ts` e `nestjs-project/src/app.controller.ts` com `@ApiOperation({ summary, description })`, `@ApiQuery` / `@ApiParam` / `@ApiBody` descritivos quando aplicável, `@Api*Response` explícitos com `description`, `type` e exemplos concretos para cada status de sucesso (`200`, `201`, `204`) e respostas de erro por status (`400`, `401`, `403`, `409`, `429`) documentando o formato `{ statusCode, error, message }` com exemplos dos códigos de erro de domínio reais (`auth-backend/TD-07`, `openapi-docs-nestjs/TD-02` Revision 2026-12-20).
4. Caso alguma opção do CLI plugin em `nestjs-project/nest-cli.json` seja ajustada, manter paridade exata em `nestjs-project/test/swagger-plugin.transformer.js` e incrementar `version` para invalidar o cache do `ts-jest` (per `openapi-docs-nestjs/TD-02`).

**Tests:** _(empty — DTOs, controllers e metadados OpenAPI são verificados via E2E em SI-7 e pela suíte `test/auth.e2e-spec.ts` existente)_

**Dependencies:** SI-3, SI-4 _(DTOs de resposta, controllers anotados e `setup-swagger.ts` já implementados)_

**Acceptance criteria:**

- Todos os DTOs em `src/common/dto/error-response.dto.ts` e `src/auth/dto/*.dto.ts` possuem `@ApiProperty`/`@ApiPropertyOptional` com `description` não-vazia, `example` concreto e `format` quando aplicável.
- Todas as operações de `AuthController` e `AppController` declaram `summary`, `description`, parâmetros/body documentados e descrições não-vazias em cada status code de resposta (sucesso e erro), com exemplos concretos de payload e de códigos de erro de domínio (`auth-backend/TD-07`).
- Nenhuma rota ou contrato runtime em `/auth/*` sofre alteração de status code ou payload (`test/auth.e2e-spec.ts` passa sem regressões).
- `npx tsc --noEmit` e `npm run lint` passam sem erros em `nestjs-project/`.

---

### SI-7 (amendment of SI-4, SI-5) — Expandir asserções E2E do contrato OpenAPI e regenerar `openapi.json` e `schema.d.ts`

**Description:** Expande a suíte E2E do Swagger para garantir que o documento OpenAPI servido em `/docs-json` não seja genérico (validando descrições, formatos, exemplos, parâmetros e erros de domínio) e regenera de forma determinística `nestjs-project/openapi.json` e `next-frontend/lib/api/schema.d.ts`.

**Technical actions:**

1. Expandir `nestjs-project/test/swagger.e2e-spec.ts` para verificar em `GET /docs-json`: metadados de topo (`info.description`, `tags`), presença de `description` e `example` nos schemas de DTOs (request, response e `ErrorResponseDto`), descrições não-vazias em todos os status codes de resposta das rotas `/auth/*` e `/`, documentação explícita de parâmetros de query/body (ex.: `GET /auth/confirm-email`) e exemplos concretos de erros de domínio por status (`400`/`401`/`403`/`409`/`429`) (per `openapi-docs-nestjs/TD-02` Revision 2026-12-20, `auth-backend/TD-07`).
2. Executar `npm run openapi:generate` dentro do container `nestjs-api` para regenerar `nestjs-project/openapi.json` com todos os novos metadados (per `openapi-docs-nestjs/TD-05`).
3. Executar `npm run api:types` em `next-frontend/` para sincronizar `next-frontend/lib/api/schema.d.ts` a partir do novo `nestjs-project/openapi.json` (per `openapi-docs-nestjs/TD-05`).
4. Validar determinismo (re-executar `openapi:generate` + `api:types` sem diff) e executar todas as verificações de Definition of Done: `npm test` e `npm run test:e2e` (sequencialmente), `npx tsc --noEmit`, `npm run lint` e `npm run build` em `nestjs-project/` via container; `npm run typecheck`, `npm run lint` e `npm run build` em `next-frontend/` (per `openapi-docs-nestjs/TD-05`).

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `setup-swagger.ts` + DTOs + `AuthController` + `AppController` | E2E: asserções de descrições, formatos, exemplos, parâmetros e respostas de erro de domínio em `/docs-json` | `test/swagger.e2e-spec.ts` |

**Dependencies:** SI-5, SI-6 _(gerador `openapi:generate` + `api:types` existentes e metadados explícitos aplicados em SI-6)_

**Acceptance criteria:**

- `test/swagger.e2e-spec.ts` falha se qualquer operação ou status code retornar descrição vazia ou se DTOs perderem `description`/`example`.
- `nestjs-project/openapi.json` regenerado contém descrições, formatos, exemplos de payload e exemplos de erro de domínio em todas as rotas documentadas.
- `next-frontend/lib/api/schema.d.ts` está sincronizado com `nestjs-project/openapi.json` e passa `npm run typecheck`, `npm run lint` e `npm run build`.
- `npm test`, `npm run test:e2e` (sequenciais), `npx tsc --noEmit`, `npm run lint` e `npm run build` passam integralmente em `nestjs-project/`.

---

## Technical Specifications

### API Contracts

_Exposição condicionada à política de ambiente (`openapi-docs-nestjs/TD-04`): habilitada por padrão em `development` e `test`; desabilitada (`404 Not Found`) em `production`, com opt-in explícito via variável de ambiente validada em Joi (`@nestjs/config`). Esquema de segurança global no documento OpenAPI: Bearer JWT (`addBearerAuth()` + `addSecurityRequirements('bearer')`), com assets estáticos servidos localmente via `node_modules` (`openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-03`). Formato de erro herdado das rotas da API: `{ statusCode, error, message }` (`auth-backend/TD-07`)._

#### GET /docs

Serve a interface interativa do Swagger UI (`SwaggerModule.setup('docs', app, ...)` com `swaggerOptions: { persistAuthorization: true }`).

**Responses:**
- `200 OK` — `text/html` com Swagger UI e assets estáticos locais (`openapi-docs-nestjs/TD-03`)
- `404 Not Found` — quando a exposição da documentação está desabilitada pela configuração de ambiente (`openapi-docs-nestjs/TD-04`)

#### GET /docs-json

Retorna a especificação OpenAPI 3.0 em JSON gerada a partir dos controllers e DTOs (`SwaggerModule.createDocument`, default `${path}-json`).

**Responses:**
- `200 OK` — `application/json` contendo `OpenAPIObject` (`openapi`, `info`, `paths`, `components.schemas`, `components.securitySchemes.bearer`) (`openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-02`)
- `404 Not Found` — quando a exposição da documentação está desabilitada pela configuração de ambiente (`openapi-docs-nestjs/TD-04`)

#### GET /docs-yaml

Retorna a especificação OpenAPI 3.0 em YAML (default `${path}-yaml` do `SwaggerModule.setup`).

**Responses:**
- `200 OK` — `text/yaml` contendo a especificação OpenAPI 3.0 (`openapi-docs-nestjs/TD-01`)
- `404 Not Found` — quando a exposição da documentação está desabilitada pela configuração de ambiente (`openapi-docs-nestjs/TD-04`)

#### Validation Rules

- Configuração de exposição (`src/config/env.validation.ts`, `openapi-docs-nestjs/TD-04`): variável booleana de opt-in/override validada via Joi (`allowUnknown: true, abortEarly: false`), com default habilitado para `NODE_ENV ∈ {'development', 'test'}` e desabilitado para `NODE_ENV === 'production'`.
- Artefato cross-layer (`openapi-docs-nestjs/TD-05`): especificação exportada em `nestjs-project/openapi.json` e convertida offline via `openapi-typescript` para `next-frontend/lib/api/schema.d.ts` (exportando `paths` e `components`).

---

## Dependency Map

```
SI-1 (root — Infra: @nestjs/swagger + CLI plugin + ts-jest transformer)
└── SI-3 — depends on SI-1 (plugin necessário para extração de metadados de DTOs/controllers)
    └── SI-4 — depends on SI-1, SI-2, SI-3 (SwaggerModule + endpoints /docs, /docs-json, /docs-yaml)
        ├── SI-5 — depends on SI-4 (export openapi.json + openapi-typescript no next-frontend)
        └── SI-6 (amendment of SI-3) — depends on SI-3, SI-4 (metadados explícitos em DTOs, controllers e DocumentBuilder)
            └── SI-7 (amendment of SI-4, SI-5) — depends on SI-5, SI-6 (asserções E2E expandidas + regeneração openapi.json e schema.d.ts)
SI-2 (root, independent — swaggerConfig + Joi env validation)
└── SI-4 — depends on SI-1, SI-2, SI-3
```

---

## Deliverables

- [ ] SI-1 — Infra: Instalar `@nestjs/swagger` e configurar CLI plugin + transformer `ts-jest`
- [ ] SI-2 — Configurar política de exposição de OpenAPI via `@nestjs/config` + Joi
- [ ] SI-3 — Extrair DTOs de resposta e anotar controllers com metadados OpenAPI
- [ ] SI-4 — Configurar `SwaggerModule` no bootstrap compartilhado e expor `/docs`, `/docs-json` e `/docs-yaml`
- [ ] SI-5 — Exportar `openapi.json` e configurar geração de tipos com `openapi-typescript` no `next-frontend`
- [ ] SI-6 (amendment of SI-3) — Enriquecer DTOs, controllers e `DocumentBuilder` com metadados OpenAPI explícitos
- [ ] SI-7 (amendment of SI-4, SI-5) — Expandir asserções E2E do contrato OpenAPI e regenerar `openapi.json` e `schema.d.ts`

**Full test suites:**

- [ ] Backend unit & integration tests pass (`docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm test`)
- [ ] Backend E2E tests pass (`docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run test:e2e`)
- [ ] Backend type-check, lint, and build pass (`docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npx tsc --noEmit && docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run lint && docker compose -f nestjs-project/compose.yaml exec -T nestjs-api npm run build`)
- [ ] Frontend type-check, lint, and build pass (`cd next-frontend && npm run typecheck && npm run lint && npm run build`)
