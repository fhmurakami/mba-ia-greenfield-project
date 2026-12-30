import { createOpenApiHttp } from "openapi-msw";

import type { BffPaths } from "@/lib/api/bff-schema";
import type { paths } from "@/lib/api/contracts";

export const TEST_API_URL = process.env.API_URL || "http://nestjs-api:3000";

export const nestHttp = createOpenApiHttp<paths>({ baseUrl: TEST_API_URL });
export const bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" });
