import type {
  AuthTokensResponseDto,
  AuthUserResponseDto,
} from "@/lib/api/contracts";

export const DEFAULT_AUTH_USER_ID = "550e8400-e29b-41d4-a716-446655440000";
export const DEFAULT_AUTH_EMAIL = "user@example.com";
export const DEFAULT_ACCESS_TOKEN = "mock-access-token";
export const DEFAULT_REFRESH_TOKEN = "mock-refresh-token";

const baseAuthUser: AuthUserResponseDto = Object.freeze({
  id: DEFAULT_AUTH_USER_ID,
  email: DEFAULT_AUTH_EMAIL,
});

const baseAuthTokens: AuthTokensResponseDto = Object.freeze({
  access_token: DEFAULT_ACCESS_TOKEN,
  refresh_token: DEFAULT_REFRESH_TOKEN,
});

export function buildAuthUser(
  overrides: Partial<AuthUserResponseDto> = {},
): AuthUserResponseDto {
  return {
    ...baseAuthUser,
    ...overrides,
  };
}

export function buildAuthTokens(
  overrides: Partial<AuthTokensResponseDto> = {},
): AuthTokensResponseDto {
  return {
    ...baseAuthTokens,
    ...overrides,
  };
}
