import type { MiddlewareHandler } from "hono";
import { cors } from "hono/cors";

/**
 * CORS eksplisit (CLAUDE.md: bukan "*").
 *
 * - Daftar origin dari env `CORS_ORIGINS` (dipisah koma), mis.
 *   `CORS_ORIGINS=https://app.example.com,http://localhost:5173`.
 * - Kosong / tidak di-set → CORS tidak dipasang sama sekali (hanya server-to-server).
 * - "*" dan "null" ditolak; setiap entri harus origin persis (skema + host [+ port]),
 *   tanpa path atau garis miring di akhir.
 */
export function parseCorsOrigins(value: string | undefined): string[] {
  const entries = (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");

  for (const entry of entries) {
    if (entry === "*" || entry.toLowerCase() === "null") {
      throw new Error(`CORS_ORIGINS tidak boleh berisi "${entry}"; tulis origin secara eksplisit`);
    }
    let url: URL;
    try {
      url = new URL(entry);
    } catch {
      throw new Error(`CORS_ORIGINS: "${entry}" bukan origin yang valid`);
    }
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.origin !== entry) {
      throw new Error(`CORS_ORIGINS: "${entry}" harus berbentuk origin persis, mis. "${url.origin}"`);
    }
  }
  return [...new Set(entries)];
}

/** Middleware CORS untuk daftar origin yang sudah divalidasi. Jangan dipanggil dengan daftar kosong. */
export function corsMiddleware(origins: readonly string[]): MiddlewareHandler {
  const allowed = new Set(origins);
  return cors({
    // Fungsi (bukan array) agar origin yang tidak dikenal tidak mendapat header sama sekali.
    origin: (origin) => (allowed.has(origin) ? origin : null),
    allowMethods: ["GET", "POST"],
    // Eksplisit: tanpa daftar ini Hono memantulkan header apa pun yang diminta browser.
    allowHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
    exposeHeaders: ["X-Request-Id", "X-RateLimit-Limit", "X-RateLimit-Remaining", "Retry-After"],
    maxAge: 600,
    // Auth lewat header Bearer, bukan cookie.
    credentials: false,
  });
}
