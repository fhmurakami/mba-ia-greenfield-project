import type { ApiError, paths } from "@/lib/api/contracts";

/**
 * 1:1 passthrough of an upstream OpenAPI path item for a BFF Route Handler
 * (`app/api/<path>/route.ts`) whose request and response contracts match upstream verbatim.
 */
export type BffPassthroughPath<P extends keyof paths> = paths[P];

/**
 * OpenAPI-compatible JSON response descriptor matching `openapi-typescript` output.
 */
export type BffJsonResponse<T> = {
  headers: {
    [name: string]: unknown;
  };
  content: {
    "application/json": T;
  };
};

/**
 * OpenAPI-compatible empty response descriptor (e.g., `204 No Content`).
 */
export type BffEmptyResponse = {
  headers: {
    [name: string]: unknown;
  };
  content?: never;
};

/**
 * Standardized BFF error response descriptor preserving `ApiError` (`ErrorResponseDto`).
 */
export type BffErrorResponse = BffJsonResponse<ApiError>;

/**
 * Maps a set of HTTP error status codes to standardized `ApiError` JSON responses.
 */
export type BffErrorResponses<
  Statuses extends number = 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500,
> = {
  [Code in Statuses]: BffErrorResponse;
};

/**
 * OpenAPI-compatible JSON request body descriptor matching `openapi-typescript` output.
 */
export type BffJsonRequestBody<T> = {
  content: {
    "application/json": T;
  };
};

type HttpSuccessStatus = 200 | 201 | 202 | 204;

/**
 * Adapts an upstream OpenAPI operation whose BFF Route Handler reshapes the 2xx response
 * (for example, stripping `access_token` / `refresh_token` from JSON into `httpOnly` cookies)
 * while preserving upstream non-2xx `ApiError` responses.
 */
export type BffWithAdaptedResponse<
  Op extends { responses: Record<number, unknown> },
  SuccessBody = never,
  SuccessStatus extends HttpSuccessStatus = 200,
> = Omit<Op, "responses"> & {
  responses: Omit<Op["responses"], HttpSuccessStatus> & {
    [Code in SuccessStatus]: [SuccessBody] extends [never]
      ? BffEmptyResponse
      : BffJsonResponse<SuccessBody>;
  };
};

/**
 * Adapts an upstream OpenAPI operation whose BFF Route Handler reads credentials from
 * `httpOnly` cookies instead of requiring a JSON request body from the browser.
 */
export type BffWithoutRequestBody<Op> = Omit<Op, "requestBody"> & {
  requestBody?: never;
};

/**
 * Derived OpenAPI path map for implemented Next.js BFF Route Handlers (`app/api/<route>/route.ts`),
 * relative to `baseUrl: "/api"`.
 *
 * Starts empty (`Record<string, never>`) so unimplemented `/api/*` endpoints fail at compile time
 * in both `bffClient` (`createClient<BffPaths>`) and `bffHttp` (`createOpenApiHttp<BffPaths>`).
 * Populate route-by-route as BFF Route Handlers are added.
 */
export type BffPaths = Record<string, never>;
