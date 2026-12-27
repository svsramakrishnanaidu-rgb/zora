import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import reactHooks from "eslint-plugin-react-hooks";

export default defineConfig([
  ...nextVitals,
  {
    plugins: { "react-hooks": reactHooks },
    rules: {
      // Next.js 16 enables the React Compiler lint rules as errors. Report
      // legacy effects and ref reads as warnings so new violations are visible
      // without blocking CI on existing behavior that is covered by tests.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
    },
  },
  globalIgnores([
    "node_modules/**",
    ".next/**",
    "zora-sites-build/**",
    "freebuff-sites-build/**",
    ".open-next/**",
    ".wrangler/**",
    ".tools/**",
    ".localdb/**",
    "cache/**",
    "public/**",
    "docs/**",
    "next-env.d.ts",
  ]),
]);
