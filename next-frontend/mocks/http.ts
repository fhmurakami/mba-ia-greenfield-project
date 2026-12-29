import { createOpenApiHttp } from "openapi-msw";

import type { BffPaths } from "@/lib/api/bff-schema";
import type { paths } from "@/lib/api/contracts";
import { env } from "@/lib/env";

export const nestHttp = createOpenApiHttp<paths>({ baseUrl: env.API_URL });
export const bffHttp = createOpenApiHttp<BffPaths>({ baseUrl: "/api" });
