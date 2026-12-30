import createClient, { type Client, type ClientOptions } from "openapi-fetch";

import type { BffPaths } from "@/lib/api/bff-schema";

export const BFF_BASE_URL = "/api";

export type BffClient = Client<BffPaths>;

function resolveBffRequestInput(input: RequestInfo | URL): RequestInfo | URL {
  if (
    typeof input === "string" &&
    input.startsWith("/") &&
    typeof window !== "undefined" &&
    (window.location?.origin?.startsWith("http://") ||
      window.location?.origin?.startsWith("https://"))
  ) {
    return `${window.location.origin}${input}`;
  }

  return input;
}

const BffRequest = function (
  input: RequestInfo | URL,
  init?: RequestInit,
): Request {
  return new globalThis.Request(resolveBffRequestInput(input), init);
} as unknown as typeof Request;

/**
 * Creates a browser-safe typed `openapi-fetch` client targeting same-origin Next.js BFF Route Handlers (`/api`).
 */
export function createBffClient(options?: ClientOptions): BffClient {
  return createClient<BffPaths>({
    baseUrl: BFF_BASE_URL,
    Request: BffRequest,
    fetch: (input: Request, init?: RequestInit) =>
      globalThis.fetch(input, init),
    ...options,
  });
}

/**
 * Default browser-safe BFF HTTP client (`baseUrl: "/api"`) for Client Components (`"use client"`).
 */
export const bffClient = createBffClient();
