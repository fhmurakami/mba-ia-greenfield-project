/**
 * Shared OpenAPI & BFF ↔ Components contract barrel (zero runtime output).
 *
 * Encapsulation boundary (enforced by ESLint `no-restricted-imports`):
 * - `lib/api/contracts.ts` is the **only** module outside `mocks/` authorized to
 *   import directly from `./schema` (`lib/api/schema.d.ts`).
 * - Feature code (`app/`, `components/`, `hooks/`) must import named contract
 *   aliases from `@/lib/api/contracts` — never raw `paths`, `operations`, or
 *   `components`.
 *
 * Two alias forms by convention as endpoints are wired:
 * 1. **Pass-through alias** — BFF returns the upstream API shape as-is
 *    (indexed from `components["schemas"][...]` or `paths[...]["responses"][200]`).
 * 2. **Reshape alias** — BFF projects or composes a subset (e.g. `Pick<...>`,
 *    `Omit<...>`, or stripping `access_token` / `refresh_token` into `httpOnly`
 *    cookies); named explicitly without indexing `paths` directly so BFF
 *    transformations remain greppable, paired with `BffPaths` in `./bff-schema`.
 */
import type { components, operations, paths } from "./schema";

export type { components, operations, paths };

export type ApiError = components["schemas"]["ErrorResponseDto"];
export type ErrorResponseDto = components["schemas"]["ErrorResponseDto"];

export type RegisterDto = components["schemas"]["RegisterDto"];
export type LoginDto = components["schemas"]["LoginDto"];
export type AuthUserResponseDto = components["schemas"]["AuthUserResponseDto"];
export type AuthTokensResponseDto =
  components["schemas"]["AuthTokensResponseDto"];
export type RefreshTokenDto = components["schemas"]["RefreshTokenDto"];
export type ResendConfirmationDto =
  components["schemas"]["ResendConfirmationDto"];
export type ForgotPasswordDto = components["schemas"]["ForgotPasswordDto"];
export type ResetPasswordDto = components["schemas"]["ResetPasswordDto"];
