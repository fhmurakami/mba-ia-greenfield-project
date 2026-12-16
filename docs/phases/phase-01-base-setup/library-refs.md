---
libs:
  "@nestjs/config":
    version: "4.0.4"
    context7_id: "/nestjs/config"
    fetched_at: "2026-12-16T09:05:21-03:00"
  "joi":
    version: "17.13.9"
    context7_id: "/hapijs/joi"
    fetched_at: "2026-12-16T09:05:21-03:00"
sources_mtime:
  docs/decisions/technical-decisions-base-setup.md: "2026-12-15 11:58:01.701277648 -0300"
---

# Library References

### @nestjs/config

_Context7 ID: `/nestjs/config` — cross-checked against installed `@nestjs/config@4.0.4` type definitions (`dist/interfaces/config-module-options.interface.d.ts`)._

- **`ConfigModule.forRoot(options?: ConfigModuleOptions)`**:
  - `isGlobal?: boolean` — registers `ConfigModule` globally so feature modules do not need explicit `ConfigModule` imports to inject `ConfigService` or namespaced tokens.
  - `load?: Array<ConfigFactory | Promise<ConfigFactory>>` — registers namespaced factories created with `registerAs()`.
  - `validationSchema?: any` — accepts a Joi schema validated against environment variables during bootstrap; throwing/failing validation prevents the NestJS application from starting.
  - `validationOptions?: Record<string, any>` — forwarded to Joi `.validate()` (e.g., `{ allowUnknown: true, abortEarly: false }`).
  - `envFilePath?: string | string[]` — path(s) to `.env` file(s) loaded via `dotenv`.
- **`registerAs(token: string, configFactory: () => T)`**:
  - Returns a callable factory function augmented with a `.KEY` symbol (`CONFIGURATION(token)`) for DI registration and lookup.
  - Can be invoked directly as a plain function (`databaseConfig()`) in non-DI contexts such as TypeORM CLI scripts (`data-source.ts`) after `import 'dotenv/config'`.
- **Typed DI injection (`ConfigType<typeof factory>`)**:
  - Inject a namespaced configuration slice directly with `@Inject(databaseConfig.KEY) private readonly dbConfig: ConfigType<typeof databaseConfig>`, or pass `inject: [databaseConfig.KEY]` to `forRootAsync` factories.
- **`ConfigService`**:
  - Retrieve scalar or nested keys via `configService.get<T>('app.port')` (e.g., in `main.ts` via `app.get(ConfigService)`).

### joi

_Context7 ID: `/hapijs/joi` — exact `v17.13.9` API documentation._

- **Schema construction (`Joi.object({...})`)**:
  - Keys are optional by default; chain `.required()` to enforce presence at startup or `.default(value)` to populate fallbacks when unset.
  - `Joi.string().valid('development', 'production', 'test').default('development')` restricts allowed enum strings.
  - `Joi.number().port().default(3000)` / `Joi.number().default(5432)` validates numeric values and TCP port ranges (`0–65535`).
- **Validation options (`any.validate(value, options)`)**:
  - `convert` (default `true`) — automatically coerces string environment variables (e.g., `'5432'`) to numbers in validated output.
  - `allowUnknown: true` (default `false`) — permits process-level OS/container environment variables not declared in the schema.
  - `abortEarly: false` (default `true`) — collects and reports all missing/invalid environment variables in a single startup error instead of stopping at the first failure.
