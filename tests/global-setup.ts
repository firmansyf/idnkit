import { execFileSync } from "node:child_process";

/** Terapkan migrasi ke database test bila TEST_DATABASE_URL tersedia. */
export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "ignore",
  });
}
