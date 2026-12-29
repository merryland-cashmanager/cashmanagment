import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Imports go one way: src -> shared <- backend, and routes -> services -> queries -> db.
const restrictImports = (files, group, message, ignores = []) => ({
  files,
  ignores,
  rules: { "no-restricted-imports": ["error", { patterns: [{ group, message }] }] },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  restrictImports(["src/**"], ["@backend/*"], "Screens talk to the backend only through src/services.", ["src/app/api/**"]),
  restrictImports(["shared/**"], ["@/*", "@backend/*"], "shared must not depend on the app or the backend."),
  restrictImports(["backend/**"], ["@/*"], "The backend must not depend on frontend files."),
  restrictImports(
    ["backend/src/{core,domain,types,queries,db}/**"],
    ["@/*", "@backend/services/*", "@backend/routes/*"],
    "Lower layers must not import services or routes.",
  ),
  restrictImports(
    ["backend/src/routes/**"],
    ["@/*", "@backend/db/*", "@backend/queries/*"],
    "Routes call services; only services use queries and the database.",
  ),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
