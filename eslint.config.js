// @ts-check
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/", "coverage/", "**/node_modules/", "src/db/generated/"] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: { allowDefaultProject: ["eslint.config.js", "packages/*/scripts/*.mjs"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Payload sensitif tidak boleh ter-log: paksa logging lewat logger terpusat.
      "no-console": ["error", { allow: ["warn", "error"] }],
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Paket npm idnkit harus murni: tanpa HTTP/DB/Node API.
    files: ["packages/idnkit/src/**/*.ts"],
    rules: {
      // core/ harus murni: tanpa HTTP/DB.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["hono", "hono/*", "@hono/*"], message: "idnkit tidak boleh bergantung pada HTTP." },
            { group: ["@prisma/*", "prisma"], message: "idnkit tidak boleh bergantung pada DB." },
            { group: ["node:*"], message: "idnkit harus portabel (paket npm)." },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    ...tseslint.configs.disableTypeChecked,
  },
);
