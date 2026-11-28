import { execFileSync } from "node:child_process";

/** Terapkan migrasi ke database test bila TEST_DATABASE_URL tersedia. */
export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  try {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: url },
      stdio: "pipe",
    });
  } catch (err) {
    const stderr = (err as { stderr?: Buffer }).stderr?.toString().trim() ?? "";
    throw new Error(
      "Gagal menerapkan migrasi ke TEST_DATABASE_URL. Jalankan `pnpm db:up`, " +
        "atau kosongkan TEST_DATABASE_URL untuk melewati test integrasi.\n" +
        stderr,
      { cause: err },
    );
  }
}
