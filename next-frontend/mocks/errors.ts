import { HttpResponse, type DefaultBodyType } from "msw";

import type { ApiError } from "@/lib/api/contracts";

export interface UntypedResponseAdapter<Body extends DefaultBodyType> {
  untyped(response: Response): HttpResponse<Body>;
}

export function buildApiError(
  statusCode: number,
  error: string,
  message: string | string[],
): ApiError {
  return {
    statusCode,
    error,
    message,
  };
}

export const DEFAULT_SERVER_ERROR: ApiError = Object.freeze(
  buildApiError(
    500,
    "INTERNAL_SERVER_ERROR",
    "Unexpected internal server error",
  ),
);

function isUntypedResponseAdapter(
  value: unknown,
): value is UntypedResponseAdapter<DefaultBodyType> {
  return (
    typeof value === "object" &&
    value !== null &&
    "untyped" in value &&
    typeof (value as UntypedResponseAdapter<DefaultBodyType>).untyped ===
      "function"
  );
}

export function buildServerErrorResponse(body?: ApiError): HttpResponse<ApiError>;
export function buildServerErrorResponse<Body extends DefaultBodyType>(
  response: UntypedResponseAdapter<Body>,
  body?: ApiError,
): HttpResponse<Body>;
export function buildServerErrorResponse<Body extends DefaultBodyType>(
  responseOrBody?: UntypedResponseAdapter<Body> | ApiError,
  maybeBody?: ApiError,
): HttpResponse<Body> | HttpResponse<ApiError> {
  if (isUntypedResponseAdapter(responseOrBody)) {
    const payload = maybeBody ?? DEFAULT_SERVER_ERROR;
    return (responseOrBody as UntypedResponseAdapter<Body>).untyped(
      HttpResponse.json(payload, { status: 500 }),
    );
  }

  const payload: ApiError = responseOrBody ?? DEFAULT_SERVER_ERROR;
  return HttpResponse.json<ApiError>(payload, { status: 500 });
}

export function buildNetworkErrorResponse() {
  return HttpResponse.error();
}
