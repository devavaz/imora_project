import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build output of any nested app, not just the one at the repo root.
    // `.preview/` holds a checked-out copy of the Telegram mini-app with its
    // own `.next/`, and linting compiled chunks reported 89 errors in
    // generated code — enough to make `npm run lint` red for reasons no
    // source change can fix, which is the same as having no lint gate.
    "**/.next/**",
    ".preview/**",
  ]),
]);

export default eslintConfig;
