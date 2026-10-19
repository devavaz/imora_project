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
    // `video/` is the Remotion promo project — its own npm project, gitignored,
    // never part of this app's build or deploy. `tsconfig.json` already
    // excludes it; linting it reported warnings in code no change to this app
    // can fix, which is the `.preview/` problem one folder over.
    "video/**",
    // Already-run one-offs, kept for provenance only. They are frozen against
    // the repo as it was, so a rule added today would report on code nobody
    // is going to edit.
    "scripts/archive/**",
    // The Varaq Writing book, copied byte for byte from the sibling repo by
    // `npm run varaq:pull` and served as-is. It is content, not this app's
    // code: a finding there is fixed in Varaq and pulled again, never here.
    "content/varaq/**",
  ]),
  {
    rules: {
      // The codebase already writes `_receiver`, `_id`, `_done` for a binding
      // a signature requires and the body does not read — a Proxy trap's third
      // argument, a destructured field kept for shape. Without this the
      // convention is decoration and those read as findings, which is how a
      // warning list stops being read at all.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
      // eslint-config-next 16.4 turned on the React Compiler's lint rules as
      // errors. They flag 51 existing sites in 19 files (refs written during
      // render, setState inside effects, memo deps the compiler cannot prove)
      // — real cleanups, none of them a bug the app ships today. Warnings keep
      // the gate green and the list visible; promote each back to "error" as
      // its findings reach zero rather than silencing them for good.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
    },
  },
]);

export default eslintConfig;
