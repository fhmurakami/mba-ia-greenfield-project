import type { HttpHandler } from "msw";

import { authHandlers } from "@/mocks/handlers/auth";
import { healthHandlers } from "@/mocks/handlers/health";

export const nestHandlers: HttpHandler[] = [...healthHandlers, ...authHandlers];

export const bffHandlers: HttpHandler[] = [];

export const handlers: HttpHandler[] = [...nestHandlers, ...bffHandlers];
