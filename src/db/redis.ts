import { createClient } from "redis";
import type { LogFn } from "../lib/logger.js";
import { inMemoryRateLimiter, redisRateLimiter, type RateLimiter } from "../lib/rate-limit.js";

const ERROR_LOG_INTERVAL_MS = 10_000;

const errorName = (err: unknown) => (err instanceof Error ? err.name : "UnknownError");

/**
 * Rate limiter bersama via Redis, dengan cadangan in-memory.
 *
 * - `disableOfflineQueue`: saat terputus, perintah langsung gagal (→ cadangan), tidak menumpuk.
 * - Koneksi dibuat di latar belakang; server tetap start walau Redis belum siap.
 * - Log hanya nama error, dibatasi frekuensinya.
 */
export function createRedisRateLimiter(url: string, log: LogFn): { limiter: RateLimiter; close: () => Promise<void> } {
  const client = createClient({
    url,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 2_000,
      reconnectStrategy: (retries: number) => Math.min(100 * 2 ** retries, 5_000),
    },
  });

  let lastErrorLog = Number.NEGATIVE_INFINITY;
  client.on("error", (err: unknown) => {
    const now = Date.now();
    if (now - lastErrorLog < ERROR_LOG_INTERVAL_MS) return;
    lastErrorLog = now;
    log({ event: "redis_connection", state: "error", error_name: errorName(err) });
  });
  client.on("ready", () => {
    log({ event: "redis_connection", state: "ready" });
  });

  // Gagal connect awal tidak fatal: reconnectStrategy terus mencoba, request memakai cadangan.
  client.connect().catch(() => undefined);

  const limiter = redisRateLimiter(
    {
      eval: (script, options) => client.eval(script, options),
    },
    {
      fallback: inMemoryRateLimiter(),
      errorLogIntervalMs: ERROR_LOG_INTERVAL_MS,
      onDegraded: (err) => {
        log({ event: "rate_limit_degraded", error_name: errorName(err) });
      },
    },
  );

  return {
    limiter,
    close: async () => {
      if (client.isOpen) await client.close();
      else client.destroy();
    },
  };
}
