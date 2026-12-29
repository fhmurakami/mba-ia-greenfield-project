import createClient, { type Client, type ClientOptions } from "openapi-fetch";

import type { BffPaths } from "@/lib/api/bff-schema";

export const BFF_BASE_URL = "/api";

export type BffClient = Client<BffPaths>;

/**
 * Creates a browser-safe typed `openapi-fetch` client targeting same-origin Next.js BFF Route Handlers (`/api`).
 */
export function createBffClient(options?: ClientOptions): BffClient {
  return createClient<BffPaths>({
    baseUrl: BFF_BASE_URL,
    ...options,
  });
}

/**
 * Default browser-safe BFF HTTP client (`baseUrl: "/api"`) for Client Components (`"use client"`).
 */
export const bffClient = createClient<BffPaths>({ baseUrl: "/api" });
