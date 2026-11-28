export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Detik sampai window berikutnya dimulai (untuk Retry-After). */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  hit(key: string, limit: number, nowMs: number): RateLimitDecision;
}

const WINDOW_MS = 60_000;
const SWEEP_THRESHOLD = 10_000;

/**
 * Fixed window per menit, disimpan di memori proses.
 * Batasan: tiap instance punya hitungan sendiri. Untuk lebih dari satu instance,
 * ganti dengan implementasi bersama (mis. Redis) lewat interface `RateLimiter`.
 */
export function inMemoryRateLimiter(): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();

  return {
    hit(key, limit, nowMs) {
      const start = nowMs - (nowMs % WINDOW_MS);
      if (windows.size > SWEEP_THRESHOLD) {
        for (const [k, w] of windows) if (w.start < start) windows.delete(k);
      }

      let w = windows.get(key);
      if (w?.start !== start) {
        w = { start, count: 0 };
        windows.set(key, w);
      }

      const allowed = w.count < limit;
      if (allowed) w.count++;
      return {
        allowed,
        limit,
        remaining: Math.max(0, limit - w.count),
        retryAfterSeconds: Math.ceil((start + WINDOW_MS - nowMs) / 1000),
      };
    },
  };
}
