> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Entities (`*.entity.ts`)

## What to test

- **Unique constraints** — inserting duplicate values on unique columns throws a PostgreSQL `23505` error
- **Not-null constraints** — inserting without required columns throws
- **Default values & timestamps** — UUID generation, `@CreateDateColumn()` (`created_at`), `@UpdateDateColumn()` (`updated_at` on mutable entities), and default column values (`is_confirmed: false`)
- **`select: false` fields** — sensitive fields (`User.password`) are omitted from default `find*` queries
- **Cascade & foreign-key integrity** — `cascade: true` and `onDelete: 'CASCADE'` behave as expected against real PostgreSQL
- **Enum columns** — invalid enum values are rejected by PostgreSQL

## Layer assignment

| Scenario                                                  | Layer                                       | Why                                                                     |
| --------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------- |
| Any entity with constraints, defaults, or `select: false` | **Integration** (`*.entity.integration-spec.ts`) | PostgreSQL enforces constraints — only a real DB proves the mapping works |
| Entity with only trivial unconstrained columns            | **Skip**                                    | Static column mapping needs no dedicated test                           |

Entities are **never** unit-tested with mocks.

## Setup pattern

Always use the hyphenated suffix `*.entity.integration-spec.ts` and the shared helpers from `test/create-test-data-source.ts` (never `localhost` fallbacks or `synchronize: true`):

```typescript
// src/users/entities/user.entity.integration-spec.ts
import { DataSource, Repository } from 'typeorm';
import {
  clearTestTables,
  createTestDataSource,
} from '../../../test/create-test-data-source';
import { Channel } from '../../channels/entities/channel.entity';
import { User } from './user.entity';

describe('User entity (integration)', () => {
  let dataSource: DataSource;
  let userRepository: Repository<User>;

  beforeAll(async () => {
    dataSource = await createTestDataSource([User, Channel]);
    userRepository = dataSource.getRepository(User);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await clearTestTables(dataSource);
  });

  it('should generate uuid, default is_confirmed to false, and populate timestamps', async () => {
    const saved = await userRepository.save(
      userRepository.create({
        email: 'test@example.com',
        password: 'hashed-password',
      }),
    );

    expect(saved.id).toBeDefined();
    expect(saved.is_confirmed).toBe(false);
    expect(saved.created_at).toBeInstanceOf(Date);
    expect(saved.updated_at).toBeInstanceOf(Date);
  });

  it('should exclude password from default select queries', async () => {
    await userRepository.save(
      userRepository.create({
        email: 'test@example.com',
        password: 'hashed-password',
      }),
    );

    const found = await userRepository.findOneBy({ email: 'test@example.com' });
    expect(found?.password).toBeUndefined();
  });
});
```

## Examples from project

- **Implemented:**
  - `src/users/entities/user.entity.integration-spec.ts` (`User`)
  - `src/channels/entities/channel.entity.integration-spec.ts` (`Channel`)
  - `src/auth/entities/refresh-token.entity.integration-spec.ts` (`RefreshToken` — immutable token row without `updated_at`)
  - `src/auth/entities/verification-token.entity.integration-spec.ts` (`VerificationToken` — PostgreSQL enum + FK cascade)
