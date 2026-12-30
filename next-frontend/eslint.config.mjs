import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const schemaBoundaryPaths = [
  {
    name: "@/lib/api/schema",
    message:
      "Do not import generated OpenAPI types from '@/lib/api/schema' in feature code. Export and consume named aliases from '@/lib/api/contracts' instead.",
  },
  {
    name: "@/lib/api/contracts",
    importNames: ["paths", "operations", "components"],
    message:
      "Import named contract aliases (e.g. ApiError, AuthUserResponseDto) from '@/lib/api/contracts' instead of indexing raw OpenAPI paths/operations/components directly.",
  },
];

const schemaBoundaryPatterns = [
  {
    group: ["!@/lib/api/schema", "**/lib/api/schema", "**/lib/api/schema.d.ts"],
    message:
      "Only 'lib/api/contracts.ts' (and 'mocks/') may import from 'lib/api/schema.d.ts'. Use '@/lib/api/contracts' instead.",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["lib/api/**", "mocks/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: schemaBoundaryPaths,
          patterns: schemaBoundaryPatterns,
        },
      ],
    },
  },
  {
    files: ["components/**/*.{ts,tsx}", "hooks/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...schemaBoundaryPaths,
            {
              name: "@/lib/api/nest-client",
              message:
                "'@/lib/api/nest-client' is server-only (BFF Route Handlers, Server Actions & RSCs). Use '@/lib/api/bff-client' ('/api') in Client Components and hooks.",
            },
          ],
          patterns: [
            ...schemaBoundaryPatterns,
            {
              group: ["!@/lib/api/nest-client", "**/lib/api/nest-client"],
              message:
                "'nest-client' is server-only. Use '@/lib/api/bff-client' ('/api') in Client Components and hooks.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
