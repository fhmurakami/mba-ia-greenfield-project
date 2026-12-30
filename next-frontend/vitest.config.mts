import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

function serverOnlyDualEnvPlugin(): Plugin {
  const virtualModuleId = "\0vitest:server-only";

  return {
    name: "vitest-server-only-dual-env",
    enforce: "pre",
    resolveId(id) {
      if (id === "server-only") {
        return virtualModuleId;
      }

      return undefined;
    },
    load(id) {
      if (id === virtualModuleId) {
        return [
          'if (typeof window !== "undefined") {',
          "  throw new Error(",
          '    "This module cannot be imported from a Client Component module. " +',
          '      "It should only be used from a Server Component.",',
          "  );",
          "}",
          "export {};",
        ].join("\n");
      }

      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [serverOnlyDualEnvPlugin(), react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    execArgv: ["--no-experimental-webstorage"],
    globals: false,
    css: false,
    passWithNoTests: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/__tests__/**/*.?(integration-)spec.{ts,tsx}"],
    exclude: ["tests/**", "node_modules/**", ".next/**", "coverage/**"],
    coverage: {
      provider: "v8",
    },
  },
});
