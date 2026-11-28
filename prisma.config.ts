import { loadEnvFile } from "node:process";
import { defineConfig } from "prisma/config";

// Muat .env jika ada (Node >= 20.12); di CI/Docker variabel datang dari environment.
try {
  loadEnvFile();
} catch {
  // .env tidak ada — abaikan.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
