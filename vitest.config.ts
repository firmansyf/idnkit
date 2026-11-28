import { loadEnvFile } from "node:process";
import { defineConfig } from "vitest/config";

// TEST_DATABASE_URL bisa datang dari .env (lokal) atau environment (CI).
try {
  loadEnvFile();
} catch {
  // .env tidak ada — abaikan.
}

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/global-setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/server.ts", "src/cli/**", "src/db/generated/**"],
      reporter: ["text", "lcov"],
      // CLAUDE.md: core/ harus 100% teruji.
      thresholds: {
        "src/core/**/*.ts": { statements: 100, branches: 100, functions: 100, lines: 100 },
      },
    },
  },
});
