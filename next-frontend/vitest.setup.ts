import "@testing-library/jest-dom/vitest";

import { loadEnvConfig } from "@next/env";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";

import { resetMswServer, startMswServer, stopMswServer } from "@/mocks/server";

loadEnvConfig(process.cwd());

if (typeof window !== "undefined" && typeof HTMLElement !== "undefined") {
  HTMLElement.prototype.hasPointerCapture ??= () => false;
  HTMLElement.prototype.setPointerCapture ??= () => {};
  HTMLElement.prototype.releasePointerCapture ??= () => {};
  HTMLElement.prototype.scrollIntoView ??= () => {};
}

beforeAll(() => {
  startMswServer();
});

afterEach(() => {
  cleanup();
  resetMswServer();
});

afterAll(() => {
  stopMswServer();
});
