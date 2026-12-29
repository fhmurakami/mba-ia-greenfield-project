import type { HttpHandler } from "msw";

import { nestHttp } from "@/mocks/http";

export const nestHandlers: HttpHandler[] = [
  nestHttp.get("/", ({ response }) => response(200).json("Hello World!")),
];

export const bffHandlers: HttpHandler[] = [];

export const handlers: HttpHandler[] = [...nestHandlers, ...bffHandlers];
