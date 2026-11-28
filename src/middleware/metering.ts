import type { MiddlewareHandler } from "hono";
import { endpointOf } from "../lib/endpoint.js";
import type { StatusClass, UsageStore } from "../lib/api-keys.js";
import type { LogFn } from "../lib/logger.js";

/**
 * Mencatat satu request ke agregat harian (key, hari UTC, endpoint, kelas status).
 * Hanya metadata — tidak ada payload. Dipasang setelah auth dan SEBELUM rate limit,
 * sehingga request yang ditolak 429 juga tercatat (sebagai 4xx).
 *
 * Pencatatan tidak ditunggu agar tidak menambah latensi; kegagalan hanya di-log.
 */
export function metering(store: UsageStore, now: () => Date, log: LogFn): MiddlewareHandler {
  return async (c, next) => {
    await next();
    const apiKey = c.get("apiKey");
    if (apiKey === undefined) return;

    store
      .increment({
        apiKeyId: apiKey.id,
        day: now().toISOString().slice(0, 10),
        endpoint: endpointOf(c),
        statusClass: statusClass(c.res.status),
      })
      .catch((err: unknown) => {
        log({
          event: "metering_failed",
          request_id: c.get("requestId"),
          api_key_id: apiKey.id,
          error_name: err instanceof Error ? err.name : "UnknownError",
        });
      });
  };
}

function statusClass(status: number): StatusClass {
  if (status >= 500) return "5xx";
  if (status >= 400) return "4xx";
  if (status >= 300) return "3xx";
  return "2xx";
}
