> Part of the `testing-guide-nestjs-project` skill (see `../SKILL.md`).

# Exception Filters (`*.filter.ts`)

## What to test

Services throw `DomainException` subclasses (`src/common/exceptions/domain.exception.ts`), while `ValidationPipe` throws `BadRequestException` on invalid DTO payloads. Global exception filters registered in `src/common/configure-app.ts` normalize them into `{ statusCode, error, message }`:

- **Domain exception → HTTP mapping** — `DomainExceptionFilter` maps `exception.httpStatus`, `exception.errorCode` (`UPPER_SNAKE_CASE`), and `exception.message`
- **Validation error normalization** — `ValidationExceptionFilter` formats validation errors with `error: 'VALIDATION_ERROR'`, passing non-validation `BadRequestException`s through cleanly
- **End-to-end wiring** — E2E suites verify filters are active via `configureApp(app)`

## Layer assignment

| Scenario                | Unit | E2E | Why                                                                   |
| ----------------------- | ---- | --- | --------------------------------------------------------------------- |
| Custom exception filter | ✅   | ✅  | Unit verifies mapping branches; E2E verifies global registration/HTTP |

## Setup pattern — Unit test

```typescript
// src/common/filters/domain-exception.filter.spec.ts
import { ArgumentsHost } from '@nestjs/common';
import { EmailAlreadyExistsException } from '../exceptions/domain.exception';
import { DomainExceptionFilter } from './domain-exception.filter';

describe('DomainExceptionFilter', () => {
  let filter: DomainExceptionFilter;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;
  let mockHost: ArgumentsHost;

  beforeEach(() => {
    filter = new DomainExceptionFilter();
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });

    mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/auth/register', method: 'POST' }),
      }),
    } as unknown as ArgumentsHost;
  });

  it('should format DomainException as { statusCode, error, message }', () => {
    filter.catch(new EmailAlreadyExistsException(), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(409);
    expect(mockJson).toHaveBeenCalledWith({
      statusCode: 409,
      error: 'EMAIL_ALREADY_EXISTS',
      message: 'Email is already registered',
    });
  });
});
```

## Examples from project

- **Implemented (`src/common/filters/`):**
  - `domain-exception.filter.ts` + `domain-exception.filter.spec.ts`
  - `validation-exception.filter.ts` + `validation-exception.filter.spec.ts`
  - Both wired globally in `src/common/configure-app.ts` and verified end-to-end in `test/auth.e2e-spec.ts`
