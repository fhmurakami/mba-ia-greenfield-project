> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Controllers (`*.controller.ts`)

## What to test

Controllers are thin delegation layers — they receive HTTP requests, delegate to services, and return responses (enforced by `nestjs-layer-separation`). Testing controllers means testing the HTTP contract via E2E tests:

- **Status codes** — correct HTTP status for each operation (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `429`)
- **Validation rejection** — global `ValidationPipe` rejects invalid or non-whitelisted fields with `400 VALIDATION_ERROR`
- **Auth & rate-limit enforcement** — protected routes return `401` without a valid Bearer JWT; `@Public()` routes remain accessible even with a stale `Authorization` header; rate-limited routes enforce `ThrottlerGuard`
- **Response shape & error mapping** — bodies match the API contract and `DomainException`s map to `{ statusCode, error, message }`

## Layer assignment

| Scenario       | Unit     | Integration | E2E       |
| -------------- | -------- | ----------- | --------- |
| Any controller | ❌ Never | —           | ✅ Always |

**Why no unit tests:** Controllers contain no business logic. Mocking a service to assert the controller returns its result is a mirror test. (The CLI-generated `app.controller.spec.ts` is legacy scaffolding — never copy it for domain controllers.)

## Setup pattern

```typescript
// test/channels.e2e-spec.ts
import { INestApplication } from '@nestjs/common';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { clearTestTables } from './create-test-data-source';
import { clearMailpitMessages } from './mailpit';

describe('ChannelsController (e2e)', () => {
  jest.setTimeout(15000);

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    dataSource = app.get(DataSource);
    throttlerStorage = app.get<ThrottlerStorageService>(getStorageToken());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    throttlerStorage.onApplicationShutdown();
    await clearTestTables(dataSource);
    await clearMailpitMessages();
  });

  describe('PATCH /channels/:id', () => {
    it('should return 401 without authentication token', async () => {
      await request(app.getHttpServer())
        .patch('/channels/00000000-0000-0000-0000-000000000000')
        .send({ name: 'Updated Name' })
        .expect(401);
    });
  });
});
```

**Key points:**

- Import `AppModule` and call **`configureApp(app)`** (`src/common/configure-app.ts`) in `beforeAll` — never duplicate `useGlobalPipes` or `useGlobalFilters` inline
- Reset `throttlerStorage.onApplicationShutdown()`, `clearTestTables(dataSource)`, and `clearMailpitMessages()` in `beforeEach`
- Keep **one scenario per `it()` block** and hoist reusable auth preconditions (`registerAndConfirmUser`, `registerConfirmAndLogin`) into suite-level helpers
- Always call `await app.close()` in `afterAll`

## When to skip

- Never write unit tests for controllers
- Avoid redundant duplicate E2E cases when an identical HTTP wiring path is already covered

## Examples from project

- **Implemented:** `AuthController` (`/auth`) — covered comprehensively in `test/auth.e2e-spec.ts` (registration, confirmation, login, refresh rotation, logout, password reset, `@Public()` enforcement, and rate limiting)
- **Upcoming:** `UsersController`, `ChannelsController`, `VideosController`, `CommentsController`, `LikesController`, `SubscriptionsController`
