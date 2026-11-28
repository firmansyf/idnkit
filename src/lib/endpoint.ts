import type { Context } from "hono";
import { matchedRoutes } from "hono/route";

/**
 * Pola route handler yang cocok dengan request (mis. "/v1/nik/parse"), untuk log dan metering.
 *
 * - Bukan URL mentah: URL bisa memuat query string berisi data sensitif.
 * - Middleware (`app.use`, method "ALL") dilewati, sehingga hasilnya tetap endpoint yang
 *   diminta walaupun respons datang dari middleware (401, 429) atau error dilempar di sana.
 * - Tidak ada route yang cocok (404) → "(unmatched)", agar path asal-asalan tidak ikut tercatat.
 */
export function endpointOf(c: Context): string {
  return matchedRoutes(c).findLast((r) => r.method !== "ALL")?.path ?? "(unmatched)";
}
