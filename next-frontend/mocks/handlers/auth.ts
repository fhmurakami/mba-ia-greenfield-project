import { buildApiError } from "@/mocks/errors";
import { buildAuthTokens, buildAuthUser } from "@/mocks/fixtures/auth";
import { nestHttp } from "@/mocks/http";

function hasBearerToken(request: Request): boolean {
  const authorization = request.headers.get("authorization");
  return Boolean(authorization?.startsWith("Bearer ") && authorization.length > 7);
}

function buildUnauthorizedError() {
  return buildApiError(401, "UNAUTHORIZED", "Missing Bearer token");
}

export const authHandlers = [
  nestHttp.post("/auth/register", ({ response }) =>
    response(201).json(buildAuthUser()),
  ),

  nestHttp.get("/auth/confirm-email", ({ response }) =>
    response(204).empty(),
  ),

  nestHttp.post("/auth/resend-confirmation", ({ response }) =>
    response(204).empty(),
  ),

  nestHttp.post("/auth/login", ({ response }) =>
    response(200).json(buildAuthTokens()),
  ),

  nestHttp.post("/auth/refresh", ({ response }) =>
    response(200).json(buildAuthTokens()),
  ),

  nestHttp.post("/auth/logout", ({ request, response }) => {
    if (!hasBearerToken(request)) {
      return response(401).json(buildUnauthorizedError());
    }

    return response(204).empty();
  }),

  nestHttp.get("/auth/me", ({ request, response }) => {
    if (!hasBearerToken(request)) {
      return response(401).json(buildUnauthorizedError());
    }

    return response(200).json(buildAuthUser());
  }),

  nestHttp.post("/auth/forgot-password", ({ response }) =>
    response(204).empty(),
  ),

  nestHttp.post("/auth/reset-password", ({ response }) =>
    response(204).empty(),
  ),
];
