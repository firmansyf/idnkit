/**
 * Generate openapi.yaml dari skema Zod.
 *   pnpm openapi:generate          tulis openapi.yaml
 *   pnpm openapi:generate --check  gagal jika openapi.yaml berbeda dari hasil generate
 */
import { readFileSync, writeFileSync } from "node:fs";
import { stringify } from "yaml";
import { createApp } from "../app.js";
import { buildOpenApiDocument } from "../openapi.js";

const HEADER = "# Dihasilkan dari skema Zod oleh `pnpm openapi:generate`. Jangan diedit manual.\n";
const OUTPUT = new URL("../../openapi.yaml", import.meta.url);

export function renderOpenApiYaml(): string {
  // Store tidak pernah dipanggil saat membangun dokumen.
  const app = createApp({
    apiKeys: { findByHash: () => Promise.resolve(null) },
    usage: { increment: () => Promise.resolve() },
    log: () => undefined,
  });
  return HEADER + stringify(buildOpenApiDocument(app), { lineWidth: 0 });
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const yaml = renderOpenApiYaml();
  if (process.argv.includes("--check")) {
    const current = readFileSync(OUTPUT, "utf8");
    if (current !== yaml) {
      console.error("openapi.yaml tidak sesuai skema Zod. Jalankan `pnpm openapi:generate`.");
      process.exit(1);
    }
  } else {
    writeFileSync(OUTPUT, yaml);
    process.stdout.write("openapi.yaml diperbarui\n");
  }
}
