> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Services (`*.service.ts`)

## What to test

- **Branch logic & invariants** — conditional flows, state transitions, anti-enumeration rules, compensation on failure, concurrency/race handling
- **Database contracts** — TypeORM queries, `select: false` inclusion (`addSelect`), atomic conditional updates (`IsNull()`), transactions, and nested savepoints against real PostgreSQL
- **External system contracts** — real SMTP delivery & HTML template rendering via Mailpit (`test/mailpit.ts`), storage adapters, queue publishing
- **Configured lib behavior** — real `JwtModule` token signing/verification/expiration claims and real `argon2` hashing/verification
- **Domain error paths** — throwing the exact `DomainException` subclass (`EmailAlreadyExistsException`, `InvalidCredentialsException`, `InvalidTokenException`, `TokenExpiredException`, `TokenReuseDetectedException`)

## Layer assignment

| Scenario                                    | Unit (`*.spec.ts`)              | Integration (`*.integration-spec.ts`) | Why                                                                           |
| ------------------------------------------- | ------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------- |
| Branching logic only (no system boundary)   | ✅ mock owned services          | —                                     | Logic can be proven in isolation                                              |
| DB access only (no branching)               | —                               | ✅ real PostgreSQL                    | The DB query/constraint contract IS the behavior                              |
| Branching + DB access                       | ✅ mock repo/owned services     | ✅ real PostgreSQL                    | Unit proves branches/races; integration proves real SQL & transactions        |
| Configured lib (JWT, Argon2)                | ✅ real lib with test config    | ✅ (when combined with DB)            | Mocking hides config/secret/digest bugs                                       |
| Side-effect dep (Mailpit SMTP, storage)     | ✅ (mock in callers' unit test) | ✅ real capture service               | Mailpit captures real SMTP (`test/mailpit.ts`)                                |
| Pure delegation (no branching, no boundary) | —                               | —                                     | Skip — no testable behavior                                                   |

## Setup pattern — Unit test (`*.service.spec.ts`)

- Mock **owned services** (`UsersService`, `MailService`) and TypeORM repositories at the boundary via `useValue`
- Use **real** `JwtModule.register(...)` and **real** `argon2` (never mock `argon2`)
- Inject typed config namespaces via `{ provide: authConfig.KEY, useValue: { ... } }`

## Setup pattern — Integration test (`*.service.integration-spec.ts`)

Always use `*.service.integration-spec.ts` (hyphenated) with `getTestTypeOrmOptions` and `clearTestTables` from `test/create-test-data-source.ts` (never `localhost` fallbacks or `synchronize: true`):

```typescript
// src/users/users.service.integration-spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  clearTestTables,
  getTestTypeOrmOptions,
} from '../../test/create-test-data-source';
import { ChannelsModule } from '../channels/channels.module';
import { Channel } from '../channels/entities/channel.entity';
import { EmailAlreadyExistsException } from '../common/exceptions/domain.exception';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

describe('UsersService (integration)', () => {
  let service: UsersService;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(getTestTypeOrmOptions([User, Channel])),
        TypeOrmModule.forFeature([User]),
        ChannelsModule,
      ],
      providers: [UsersService],
    }).compile();

    service = moduleRef.get(UsersService);
    dataSource = moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await clearTestTables(dataSource);
  });

  it('should create user with derived channel and normalize email', async () => {
    const user = await service.createUserWithChannel(
      '  Creator@Example.com ',
      'hashed-password',
    );

    expect(user.email).toBe('creator@example.com');
    expect(user.channel.nickname).toBe('creator');
  });

  it('should translate duplicate email into EmailAlreadyExistsException', async () => {
    await service.createUserWithChannel('dup@example.com', 'hashed-password');

    await expect(
      service.createUserWithChannel('DUP@example.com', 'other-hash'),
    ).rejects.toThrow(EmailAlreadyExistsException);
  });
});
```

## Examples from project

- **Implemented:**
  - `AuthService` — `src/auth/auth.service.spec.ts` (unit with real `JwtModule` + `argon2`) and `src/auth/auth.service.integration-spec.ts` (real PostgreSQL + Mailpit, `jest.setTimeout(15000)`)
  - `UsersService` — `src/users/users.service.spec.ts` + `src/users/users.service.integration-spec.ts`
  - `ChannelsService` — `src/channels/channels.service.spec.ts` + `src/channels/channels.service.integration-spec.ts` (plus pure utility `src/channels/nickname.util.spec.ts`)
  - `MailService` — `src/mail/mail.service.integration-spec.ts` (real Mailpit SMTP capture)
