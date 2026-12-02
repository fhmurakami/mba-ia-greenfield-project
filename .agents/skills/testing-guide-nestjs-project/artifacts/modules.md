> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Modules (`*.module.ts`)

## What to test

- **DI compilation** — `Test.createTestingModule({ imports: [...] }).compile()` resolves every provider without missing imports or circular dependencies
- **Configured import resolution** — `TypeOrmModule.forFeature()`, `JwtModule.registerAsync()`, `ThrottlerModule.forRootAsync()`, `MailerModule.forRootAsync()` resolve cleanly with global `ConfigModule`
- **Export encapsulation** — exported services (`UsersService`, `ChannelsService`, `AuthService`) are resolvable, while internal `Repository<Entity>` tokens remain private to the module

## Layer assignment & file naming

| Scenario                                                                          | File Pattern                    | Why                                                                                 |
| --------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------- |
| Module with configured imports that do **not** connect to PostgreSQL              | `*.module.spec.ts`              | Pure DI resolution (e.g., `mail.module.spec.ts`)                                    |
| Module importing `TypeOrmModule` or DB-backed domain modules                      | `*.module.integration-spec.ts`  | `.compile()` initializes PostgreSQL connections; runs serially with `maxWorkers: 1` |
| Trivial module with no configured imports (or `AppModule`, covered by E2E suites) | **Skip**                        | DI errors surface immediately in service or E2E tests                               |

## Setup pattern — Non-DB module (`*.module.spec.ts`)

```typescript
// src/mail/mail.module.spec.ts
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import appConfig from '../config/app.config';
import mailConfig from '../config/mail.config';
import { MailModule } from './mail.module';
import { MailService } from './mail.service';

describe('MailModule', () => {
  it('should compile and export MailService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [appConfig, mailConfig] }),
        MailModule,
      ],
    }).compile();

    expect(moduleRef.get(MailService)).toBeDefined();
    await moduleRef.close();
  });
});
```

## Setup pattern — DB-connected module (`*.module.integration-spec.ts`)

Always use `getTestTypeOrmOptions()` from `test/create-test-data-source.ts` (never `localhost` fallbacks or `synchronize: true`):

```typescript
// src/channels/channels.module.integration-spec.ts
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { getTestTypeOrmOptions } from '../../test/create-test-data-source';
import { User } from '../users/entities/user.entity';
import { ChannelsModule } from './channels.module';
import { ChannelsService } from './channels.service';
import { Channel } from './entities/channel.entity';

describe('ChannelsModule', () => {
  it('should compile and export ChannelsService without leaking Channel repository', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(getTestTypeOrmOptions([User, Channel])),
        ChannelsModule,
      ],
    }).compile();

    expect(moduleRef.get(ChannelsService)).toBeDefined();
    await moduleRef.close();
  });
});
```

## Examples from project

- **Implemented:**
  - `src/mail/mail.module.spec.ts` (no PostgreSQL connection)
  - `src/channels/channels.module.integration-spec.ts` (connects to PostgreSQL)
  - `src/users/users.module.integration-spec.ts` (connects to PostgreSQL)
  - `src/auth/auth.module.integration-spec.ts` (connects to PostgreSQL; verifies `JwtModule` + `ThrottlerModule` + `AuthService` exports)
