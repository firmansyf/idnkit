export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Detik sampai window berikutnya dimulai (untuk Retry-After). */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  hit(key: string, limit: number, nowMs: number): Promise<RateLimitDecision>;
}

/** Fixed window per menit. */
const WINDOW_MS = 60_000;
const SWEEP_THRESHOLD = 10_000;

const windowStart = (nowMs: number) => nowMs - (nowMs % WINDOW_MS);
const retryAfter = (nowMs: number) => Math.ceil((windowStart(nowMs) + WINDOW_MS - nowMs) / 1000);

/**
 * Disimpan di memori proses: tiap instance punya hitungan sendiri. Dipakai bila REDIS_URL tidak
 * di-set, dan sebagai cadangan saat Redis tidak bisa dihubungi.
 */
export function inMemoryRateLimiter(): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();

  return {
    hit(key, limit, nowMs) {
      const start = windowStart(nowMs);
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
      return Promise.resolve({
        allowed,
        limit,
        remaining: Math.max(0, limit - w.count),
        retryAfterSeconds: retryAfter(nowMs),
      });
    },
  };
}

/** Subset client Redis yang dipakai (node-redis v6 `client.eval`). */
export interface RedisEvalClient {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
}

/**
 * INCR atomik; TTL dipasang pada hit pertama sehingga key hilang sendiri setelah window berakhir
 * (+1 detik untuk toleransi selisih jam antar instance).
 *
 * TTL RELATIF (PEXPIRE), bukan waktu absolut (PEXPIREAT): dengan waktu absolut dari jam aplikasi,
 * jam aplikasi yang tertinggal dari jam Redis membuat key langsung kedaluwarsa dan rate limit
 * diam-diam tidak berlaku.
 */
const INCR_WINDOW = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return count
`;

export interface RedisRateLimiterOptions {
  /** Dipakai saat Redis gagal/lambat, agar API tetap terbatasi (per instance) dan tetap melayani. */
  fallback: RateLimiter;
  /** Dipanggil paling sering sekali per `errorLogIntervalMs` selama Redis bermasalah. */
  onDegraded: (err: unknown) => void;
  timeoutMs?: number;
  errorLogIntervalMs?: number;
  keyPrefix?: string;
}

/**
 * Rate limit bersama antar instance lewat Redis. Window dihitung dari jam aplikasi; selisih jam
 * antar instance membuat batas window sedikit bergeser, tidak membuat hitungan terpisah.
 * Key hanya memuat id API key (bukan key mentah, bukan payload).
 */
export function redisRateLimiter(client: RedisEvalClient, options: RedisRateLimiterOptions): RateLimiter {
  const { fallback, onDegraded, timeoutMs = 100, errorLogIntervalMs = 10_000, keyPrefix = "idnkit:rl:" } = options;
  let lastLoggedAt = Number.NEGATIVE_INFINITY;

  return {
    async hit(key, limit, nowMs) {
      const start = windowStart(nowMs);
      try {
        const reply = await withTimeout(
          client.eval(INCR_WINDOW, {
            keys: [`${keyPrefix}${key}:${String(start)}`],
            arguments: [String(start + WINDOW_MS + 1000 - nowMs)],
          }),
          timeoutMs,
        );
        const count = Number(reply);
        if (!Number.isInteger(count) || count < 1) throw new TypeError("unexpected Redis reply");
        return {
          allowed: count <= limit,
          limit,
          remaining: Math.max(0, limit - count),
          retryAfterSeconds: retryAfter(nowMs),
        };
      } catch (err) {
        if (nowMs - lastLoggedAt >= errorLogIntervalMs) {
          lastLoggedAt = nowMs;
          onDegraded(err);
        }
        return fallback.hit(key, limit, nowMs);
      }
    },
  };
}

class RedisTimeoutError extends Error {
  override name = "RedisTimeoutError";
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new RedisTimeoutError(`Redis did not answer within ${String(ms)} ms`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}
