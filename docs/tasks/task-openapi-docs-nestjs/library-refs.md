---
libs:
  "@nestjs/swagger":
    version: "^11.0.0"
    context7_id: "/nestjs/swagger"
    fetched_at: "2026-12-16T17:57:00-03:00"
  "openapi-typescript":
    version: "^7.0.0"
    context7_id: "/openapi-ts/openapi-typescript"
    fetched_at: "2026-12-16T17:57:00-03:00"
sources_mtime:
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-16 17:56:37.806236628 -0300"
---

# Library References

### @nestjs/swagger

Official NestJS 11 OpenAPI (Swagger) module (`DocumentBuilder`, `SwaggerModule`, and `@nestjs/swagger/plugin`). Context7 sources: `/nestjs/swagger` and `/nestjs/docs.nestjs.com`.

#### DocumentBuilder & Bearer JWT Security

```ts
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

const config = new DocumentBuilder()
  .setTitle('StreamTube API')
  .setVersion('1.0')
  .addBearerAuth()
  .addSecurityRequirements('bearer') // applies bearer requirement globally; override public routes if needed
  .build();
```

- `addBearerAuth()` registers the HTTP Bearer JWT security scheme (`bearer`).
- `addSecurityRequirements('bearer')` declares global Bearer auth matching a global `JwtAuthGuard`; controllers/handlers can also be annotated with `@ApiBearerAuth()` or `@ApiSecurity()`.

#### SwaggerModule.setup & SwaggerCustomOptions

```ts
public static setup(
  path: string,
  app: INestApplication,
  documentOrFactory: OpenAPIObject | (() => OpenAPIObject),
  options?: SwaggerCustomOptions,
): void
```

Key options relevant to this task:
- `documentOrFactory`: pass a pre-built `OpenAPIObject` (e.g., `SwaggerModule.createDocument(app, config)`) or a lazy factory `() => SwaggerModule.createDocument(app, config)`.
- Default raw definition URLs are `${path}-json` and `${path}-yaml`, overridable via `jsonDocumentUrl` / `yamlDocumentUrl`.
- `ui`: boolean (`swaggerUiEnabled` is deprecated); `raw`: boolean or `('json' | 'yaml')[]`.
- `swaggerOptions`: `{ persistAuthorization: true }` forwards to `SwaggerUIBundle` so Bearer tokens persist across page reloads.
- `customSiteTitle`: custom HTML `<title>` for Swagger UI.
- Static Swagger UI assets are served locally from `node_modules` (no external CDN required).

#### CLI Plugin (`nest-cli.json`) & `ts-jest` AST Transformer

In `nest-cli.json`:

```json
{
  "compilerOptions": {
    "plugins": [
      {
        "name": "@nestjs/swagger",
        "options": {
          "classValidatorShim": true,
          "introspectComments": false
        }
      }
    ]
  }
}
```

Key `PluginOptions` (`@nestjs/swagger/plugin`):
- `dtoFileNameSuffix?: string | string[]` (default `['.dto.ts', '.entity.ts']`)
- `controllerFileNameSuffix?: string | string[]` (default `['.controller.ts']`)
- `classValidatorShim?: boolean` (default `true` — reflects `class-validator` decorators into OpenAPI schema constraints)
- `introspectComments?: boolean` (requires `"removeComments": false` in `tsconfig.json` if enabled)
- `skipAutoHttpCode?: boolean`, `skipDefaultValues?: boolean`, `autoFillEnumName?: boolean`

For `ts-jest` (Jest 29+/30), create a transformer wrapper (e.g., `test/swagger-plugin.transformer.js`) and register it in `transform` under `astTransformers.before`:

```js
const transformer = require('@nestjs/swagger/plugin');

module.exports.name = 'nestjs-swagger-transformer';
// Bump version whenever plugin options change so Jest invalidates its cache
module.exports.version = 1;

module.exports.factory = (cs) => {
  return transformer.before(
    {
      classValidatorShim: true,
    },
    cs.program,
  );
};
```

```json
{
  "transform": {
    "^.+\\.(t|j)s$": [
      "ts-jest",
      {
        "astTransformers": {
          "before": ["<rootDir>/swagger-plugin.transformer.js"]
        }
      }
    ]
  }
}
```

### openapi-typescript

Zero-runtime-cost OpenAPI 3.0/3.1 to TypeScript type generator (`devDependency` in `next-frontend/`). Context7 source: `/openapi-ts/openapi-typescript`.

#### CLI Usage (Local `openapi.json` → `.d.ts`)

```bash
npx openapi-typescript ../nestjs-project/openapi.json -o ./lib/api/schema.d.ts
```

- `-o` / `--output` specifies the generated TypeScript declaration file path.
- Supports local JSON/YAML files offline without a running backend server.

#### Consuming Generated Types

```ts
import type { paths, components } from '@/lib/api/schema';

type LoginDto = components['schemas']['LoginDto'];
type LoginResponse =
  paths['/auth/login']['post']['responses'][200]['content']['application/json'];
```
