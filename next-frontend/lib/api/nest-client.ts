import "server-only";

import { cookies } from "next/headers";
import createClient, { type Client } from "openapi-fetch";

import type { paths } from "@/lib/api/contracts";
import { env } from "@/lib/env";

export const DEFAULT_ACCESS_TOKEN_COOKIE = "access_token";

export type NestClient = Client<paths>;

export interface CreateNestClientInit {
  accessToken?: string;
  headers?: HeadersInit;
}

function buildNestHeaders(
  init?: CreateNestClientInit,
): HeadersInit | undefined {
  if (!init?.accessToken) {
    return init?.headers;
  }

  const mergedHeaders = new Headers(init.headers);
  if (!mergedHeaders.has("Authorization")) {
    mergedHeaders.set("Authorization", `Bearer ${init.accessToken}`);
  }
  return mergedHeaders;
}

/**
 * Creates a server-only typed `openapi-fetch` client targeting the upstream API (`env.API_URL`).
 * Safe for BFF Route Handlers, Server Actions, and RSCs (does not call `cookies()` implicitly).
 */
export function createNestClient(init?: {
  accessToken?: string;
  headers?: HeadersInit;
}): NestClient {
  return createClient<paths>({
    baseUrl: env.API_URL,
    headers: buildNestHeaders(init),
    fetch: (input: Request, initOptions?: RequestInit) =>
      globalThis.fetch(input, initOptions),
  });
}

/**
 * Returns a stateless public upstream API client with no implicit `cookies()` access,
 * compatible with Next.js 16.5 `"use cache"` scopes under `cacheComponents: true`.
 */
export function getPublicNestClient(headers?: HeadersInit): NestClient {
  return createNestClient(headers ? { headers } : undefined);
}

/**
 * Returns a request-scoped upstream API client for dynamic contexts (`app/api/<route>/route.ts`,
 * dynamic RSCs behind `<Suspense>`, Server Actions, and `"use cache: private"`), forwarding
 * `Authorization: Bearer <token>` when the access-token cookie is present.
 */
export async function getAuthenticatedNestClient(
  cookieName: string = DEFAULT_ACCESS_TOKEN_COOKIE,
  headers?: HeadersInit,
): Promise<NestClient> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(cookieName)?.value;

  return createNestClient({
    accessToken,
    headers,
  });
}
