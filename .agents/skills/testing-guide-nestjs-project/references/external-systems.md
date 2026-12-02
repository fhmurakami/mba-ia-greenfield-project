> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# External System Strategies

How each external system is handled in tests. All tests run inside the `nestjs-api` Docker container — **never** use `localhost` or `127.0.0.1` to connect to sibling containers (`db`, `mailpit`, queue, storage).

---

## PostgreSQL — Real (Docker `db` Service)

**Strategy:** Real PostgreSQL database via the `db` Compose service, with schema managed strictly by TypeORM migrations (`synchronize: false` in all environments) and shared connection/cleanup helpers in `test/create-test-data-source.ts`.

**Connection & cleanup helpers (`test/create-test-data-source.ts`):**

```typescript
import {
  clearTestTables,
  createTestDataSource,
  getTestTypeOrmOptions,
} from '../../test/create-test-data-source';

// In NestJS TestingModule integration tests:
TypeOrmModule.forRoot(getTestTypeOrmOptions([User, Channel]))

// In standalone entity integration tests:
const dataSource = await createTestDataSource([User, Channel]);

// In beforeEach — truncates tables with RESTART IDENTITY CASCADE:
await clearTestTables(dataSource);
```

**Test isolation & schema rules:**

- Ensure `npm run migration:run` has been executed whenever a fresh `db` container is created
- Use `clearTestTables(dataSource)` in `beforeEach` — never `repository.delete({})` (throws `Empty criteria(s) are not allowed`)
- Never set `synchronize: true` in application or standard test DataSources; only `src/database/migrations.integration-spec.ts` exercises isolated database migration `up`/`down`/`up` cycles
- `package.json` configures `maxWorkers: 1` so integration suites sharing PostgreSQL run serially without cross-file interference

---

## Object Storage — Local Filesystem

**Strategy:** Local filesystem storage in development and tests; S3/MinIO in production.

**Approach:**

- Use a storage abstraction (e.g., `StorageService`) switching between local filesystem and S3/MinIO
- In tests, use the local filesystem adapter or containerized MinIO (using its Compose service name, never `localhost`)
- Use a temporary directory for local test uploads (`os.tmpdir()`) and clean up in `afterAll`

```typescript
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

describe('StorageService (integration)', () => {
  const testDir = path.join(os.tmpdir(), 'streamtube-test-uploads');

  afterAll(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('should upload and retrieve a file', async () => {
    const buffer = Buffer.from('test content');
    const key = await storageService.upload(buffer, 'test.txt');

    const retrieved = await storageService.get(key);
    expect(retrieved.toString()).toBe('test content');
  });
});
```

---

## Message Queue — Real (Docker)

**Strategy:** Real message broker in Docker (using its Compose service name as host, never `localhost`).

**Setup pattern (BullMQ + Redis example):**

```typescript
BullModule.forRoot({
  connection: {
    host: process.env.REDIS_HOST ?? 'redis',
    port: Number(process.env.REDIS_PORT ?? 6379),
  },
}),
BullModule.registerQueue({ name: 'video-processing' }),
```

---

## Email — Mailpit (Real SMTP Capture)

**Strategy:** Mailpit (`mailpit` service in `compose.yaml`, SMTP port `1025`, HTTP API/UI port `8025`) captures all outgoing emails for inspection via its REST API. No emails are mocked in integration or E2E tests.

**Shared helper (`test/mailpit.ts`):**

Inside `nestjs-api`, Mailpit's API lives at `http://${process.env.MAIL_HOST ?? 'mailpit'}:8025` (never `http://localhost:8025`). Always reuse the helpers in `test/mailpit.ts`:

```typescript
import {
  clearMailpitMessages,
  extractConfirmationTokenFromMailpit,
  extractPasswordResetTokenFromMailpit,
  getMailpitMessages,
} from '../../test/mailpit';

describe('MailService (integration)', () => {
  jest.setTimeout(15000);

  beforeEach(async () => {
    await clearMailpitMessages();
  });

  it('should send confirmation email with clickable token link', async () => {
    const rawToken = 'a'.repeat(64);
    await mailService.sendConfirmationEmail('user@test.com', rawToken);

    const messages = await getMailpitMessages();
    expect(messages).toHaveLength(1);
    expect(messages[0].To[0].Address).toBe('user@test.com');

    const extracted = await extractConfirmationTokenFromMailpit();
    expect(extracted).toBe(rawToken);
  });
});
```

**Key points:**

- Always call `clearMailpitMessages()` in `beforeEach` for test isolation
- Set `jest.setTimeout(15000)` on integration/E2E suites performing real SMTP + Argon2 + PostgreSQL I/O
- On the host machine (browser or `api.http`), Mailpit's Web UI and API are exposed at `http://localhost:8025`
